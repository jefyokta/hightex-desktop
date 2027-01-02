import { writeFile } from "node:fs/promises";
import { CategoryFormat } from "../src/document-engine/category";
import { CategoryArchive } from "../src/document-engine/category/archive";
import { CategorySource } from "../src/document-engine/category/source";
import type { CategoryPreviewInput } from "../electron/utilities/category-preview-input";

export const remoteCommands = {
  status: { values: ["category"], booleans: ["json", "help"] },
  upload: { values: ["category", "version", "min-desktop", "revision"], booleans: ["json", "help"] },
  review: { values: ["category", "revision", "out"], booleans: ["json", "help"] },
  publish: { values: ["category", "revision", "digest", "previous"], booleans: ["activate", "json", "help"] },
  activate: { values: ["category", "digest", "previous"], booleans: ["json", "help"] },
};

export type RemoteCommand = keyof typeof remoteCommands;
export class UsageError extends Error {}

type RequestOptions = {
  env: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
};

function endpoint(env: NodeJS.ProcessEnv) {
  const server = env.HIGHTEX_HXC_SERVER?.trim();
  if (!server) throw new UsageError("Set HIGHTEX_HXC_SERVER to the Web origin");
  let url: URL;
  try {
    url = new URL(server);
  } catch {
    throw new UsageError("HIGHTEX_HXC_SERVER must be a valid Web origin");
  }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:"))
    throw new UsageError("HXC requires HTTPS except on localhost");
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new UsageError("HIGHTEX_HXC_SERVER must be an origin without credentials or path");
  return url.origin;
}

function validDigest(value: string | null) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}

// Old archives often omit the minimum Desktop version. Repack only in memory,
// preserving the category and the validated source files.
export async function prepareUpload(input: CategoryPreviewInput, version?: string, minimum?: string) {
  if (!version && !minimum) return input;
  const archive = await CategoryFormat.readArchive(input.bytes, input.identity);
  const { manifest } = archive;
  if (manifest.entrypoint !== "format.json")
    throw new UsageError("Server drafts require format.json as the entrypoint");
  const paths = [manifest.entrypoint, ...manifest.assets];
  return CategorySource.read(Object.fromEntries(paths.map(path => [path, archive.bytes(path)])), {
    categoryId: input.identity.categoryId,
    resourceVersion: version ?? input.identity.resourceVersion,
    minDesktopVersion: minimum ?? manifest.minDesktopVersion,
  });
}

export async function remoteHxc(
  command: RemoteCommand,
  categoryId: number,
  values: Record<string, string>,
  activate: boolean,
  input: CategoryPreviewInput | undefined,
  options: RequestOptions,
) {
  const origin = endpoint(options.env);
  const token = options.env.HIGHTEX_HXC_TOKEN?.trim();
  if (!token) throw new UsageError("Set HIGHTEX_HXC_TOKEN to a category manager's API token");
  const base = `${origin}/api/v2/category-formats/${categoryId}`;
  const revision = Number(values.revision);
  if (command !== "status" && command !== "activate" &&
      (!/^(0|[1-9]\d{0,9})$/.test(values.revision ?? "") || (command !== "upload" && !revision)))
    throw new UsageError("Pass --revision from hxc:status (0 for the first upload)");

  async function request(path: string, payload?: FormData | Record<string, unknown>) {
    const json = payload && !(payload instanceof FormData);
    const response = await (options.fetcher ?? fetch)(base + path, {
      method: payload ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(json && { "Content-Type": "application/json" }),
      },
      body: payload instanceof FormData ? payload : json ? JSON.stringify(payload) : undefined,
      redirect: "error",
      signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const reason = data?.message ?? data?.error ?? response.statusText;
      throw Error(`HXC HTTP ${response.status}: ${reason}`);
    }
    return response;
  }

  if (command === "review") {
    const response = await request("/draft/" + revision);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const archive = await CategoryArchive.read(bytes);
    const identity = archive.identity;
    const digest = response.headers.get("X-HighTex-Format-Digest");
    const previous = response.headers.get("X-HighTex-Previous-Digest");
    const mode = response.headers.get("X-HighTex-Latest-Only");
    if (identity.categoryId !== categoryId || identity.digest !== digest ||
        !previous || (previous !== "none" && !validDigest(previous)) ||
        (mode !== "true" && mode !== "false"))
      throw Error("Invalid HXC review response. Check the category, digest and server version.");
    CategoryFormat.fromArchive(archive);
    if (values.out) await writeFile(values.out, bytes, { flag: "wx" });
    return { ...identity, revision, minDesktopVersion: archive.manifest.minDesktopVersion,
      previous, latestOnly: mode === "true", output: values.out };
  }

  let response: Response;
  if (command === "status") {
    response = await request("");
  } else if (command === "upload") {
    if (!input) throw new UsageError("Provide a folder or .hxc archive");
    const form = new FormData();
    form.set("revision", String(revision));
    form.set("archive", new Blob([new Uint8Array(input.bytes)], { type: "application/x-hightex" }), "draft.hxc");
    response = await request("/draft", form);
  } else {
    const { digest, previous } = values;
    if (!validDigest(digest)) throw new UsageError("Pass --digest from hxc:review");
    if (previous !== "none" && !validDigest(previous))
      throw new UsageError("Pass --previous=<active digest> or --previous=none");
    response = await request("/" + command, {
      digest, previous: previous === "none" ? null : previous,
      ...(command === "publish" && { revision, activate }),
    });
  }
  const result = await response.json();
  if (result?.categoryId !== categoryId ||
      (command === "status" && !Number.isSafeInteger(result.revision)) ||
      (command === "upload" && result.revision !== revision + 1) ||
      (command === "publish" && (result.digest !== values.digest || result.activated !== activate)) ||
      (command === "activate" && (result.digest !== values.digest || result.activated !== true)))
    throw Error("Unexpected HXC API response. Check hxc:status before retrying.");
  return result;
}
