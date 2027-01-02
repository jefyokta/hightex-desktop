import { prepareUpload, remoteCommands, remoteHxc, UsageError, type RemoteCommand } from "./hxc-remote";
import { runLivePreview } from "./hxc-live";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import {
  dirname,
  isAbsolute as isAbsolutePath,
  join,
  relative as relativePath,
  resolve,
  sep as pathSep,
} from "node:path";
import { resolveCategoryPreviewInput } from "../electron/utilities/category-preview-input";
import { CategoryFormat } from "../src/document-engine/category";
import { CategoryDesktopVersion } from "../src/document-engine/category/desktop-version";
import { CategoryPackageError } from "../src/exception/category-package-error";
import { describeError, type ErrorDetails } from "../src/exception/error-description";
import {
  buildHxcCliRequestUrl,
  type HxcCliCompileRequest,
  type HxcCliDocumentsRequest,
  type HxcCliRequest,
  type HxcCliSourceMode,
} from "../shared/hxc-cli";

export type HxcSourceMode = HxcCliSourceMode;

export interface HxcSourceFlags {
  categoryId?: number;
  resourceVersion?: string;
  minDesktopVersion?: string;
}

export interface HxcAppInvocation extends HxcSourceFlags {
  readonly documentId: string;
  readonly source: string;
  readonly mode: HxcSourceMode;
  readonly output: string;
  readonly watermark?: boolean;
}

export interface HxcCollectedDocument {
  readonly id: string;
  readonly title: string;
  readonly updatedAt?: string;
}

export interface HxcDocumentsResult {
  readonly ok: boolean;
  readonly documents?: HxcCollectedDocument[];
  readonly error?: ErrorDetails;
}

export interface HxcCliDependencies {
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
  env?: NodeJS.ProcessEnv;
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  platform?: NodeJS.Platform;
  tempDir?: string;
  debounceMs?: number;
  resultTimeoutMs?: number;
  signal?: AbortSignal;
  watchSource?: (source: string, onChange: () => void) => () => void;
  invokeApp?: (invocation: HxcAppInvocation) => Promise<CategoryCompileResult>;
  queryAppDocuments?: () => Promise<HxcDocumentsResult>;
  openFile?: (path: string) => void;
  openUrl?: (url: string) => Promise<void> | void;
}

const usage = [
  "HighTex HXC maintainer tool",
  "",
  "Usage:",
  "  bun run hxc:validate <folder|file.hxc> [--category=<id>] [--version=<version>] [--min-desktop=<x.y.z>] [--json]",
  "  bun run hxc:dev <folder|file.hxc> --document=<id> [--category=<id>] [--version=<version>] [--min-desktop=<x.y.z>] [--preview=html|pdf] [--out=<path>] [--open] [--watermark]",
  "  bun run hxc:documents [--json]",
  "",
  "Web commands (set HIGHTEX_HXC_SERVER and HIGHTEX_HXC_TOKEN):",
  "  bun run hxc:status --category=<id>",
  "  bun run hxc:upload <folder|file.hxc> --revision=<n> [--category=<id> --version=<version> --min-desktop=<x.y.z>]",
  "  bun run hxc:review --category=<id> --revision=<n> [--out=<new-file.hxc>]",
  "  bun run hxc:publish --category=<id> --revision=<n> --digest=<sha256> --previous=<sha256|none> [--activate]",
  "  bun run hxc:activate --category=<id> --digest=<sha256> --previous=<sha256|none>",
  "  Latest-only publication requires --activate and removes older releases.",
  "",
  "Options:",
  "  --category=<id>        Category id for Web commands or a source folder without manifest.json",
  "  For upload, --version and --min-desktop may override a manifest in memory.",
  "  --version=<version>    Resource version for a source folder (default: 0.0.0-dev)",
  "  --min-desktop=<x.y.z>  Minimum Desktop version for a source folder",
  "  --json                 Print results as JSON",
  "  --document=<id>        Document rendered for the preview",
  "  --preview=html|pdf     Watch HTML or PDF (default: pdf). HTML with --json streams extension events.",
  "  --out=<path>           Preview output outside the source, default under <temp>/hightex-hxc-preview",
  "  --open                 Open the preview after the first successful render",
  "  --watermark            Render the preview with the HighTex watermark",
  "  -h, --help             Show this help",
  "",
  "Exit codes: 0 okay, 1 validation or render failure, 2 usage error",
];

const commandSpec: Record<string, { values: string[]; booleans: string[] }> = {
  ...remoteCommands,
  validate: {
    values: ["category", "version", "min-desktop"],
    booleans: ["json", "help"],
  },
  dev: {
    values: ["category", "version", "min-desktop", "document", "out", "preview"],
    booleans: ["open", "watermark", "json", "help"],
  },
  documents: {
    values: [],
    booleans: ["json", "help"],
  },
};

interface ParsedCommand {
  positionals: string[];
  values: Record<string, string>;
  flags: Set<string>;
}

function parseCommandArguments(command: string, tokens: string[]): ParsedCommand {
  const spec = commandSpec[command];
  const parsed: ParsedCommand = { positionals: [], values: {}, flags: new Set() };
  for (const token of tokens) {
    if (token === "-h") {
      parsed.flags.add("help");
      continue;
    }
    if (!token.startsWith("--")) {
      parsed.positionals.push(token);
      continue;
    }
    const body = token.slice(2);
    const equals = body.indexOf("=");
    const key = equals === -1 ? body : body.slice(0, equals);
    const value = equals === -1 ? undefined : body.slice(equals + 1);
    if (spec.booleans.includes(key)) {
      if (value !== undefined) throw new UsageError(`Flag --${key} does not take a value`);
      parsed.flags.add(key);
      continue;
    }
    if (spec.values.includes(key)) {
      if (value === undefined) throw new UsageError(`Flag --${key} requires a value (--${key}=<value>)`);
      if (!value.trim()) throw new UsageError(`Flag --${key} must not be empty`);
      parsed.values[key] = value;
      continue;
    }
    throw new UsageError(`Unknown flag --${key} for ${command}`);
  }
  return parsed;
}

function readSourceFlags(parsed: ParsedCommand): HxcSourceFlags {
  const flags: HxcSourceFlags = {};
  const category = parsed.values.category;
  if (category !== undefined) {
    if (!/^[1-9][0-9]*$/.test(category) || !Number.isSafeInteger(Number(category)))
      throw new UsageError("--category must be a positive integer");
    flags.categoryId = Number(category);
  }
  if (parsed.values.version !== undefined) flags.resourceVersion = parsed.values.version;
  const minDesktop = parsed.values["min-desktop"];
  if (minDesktop !== undefined) {
    if (!CategoryDesktopVersion.isMinimum(minDesktop))
      throw new UsageError("--min-desktop must be a MAJOR.MINOR.PATCH version");
    flags.minDesktopVersion = minDesktop;
  }
  return flags;
}

function hasIdentityFlags(flags: HxcSourceFlags) {
  return (
    flags.categoryId !== undefined ||
    flags.resourceVersion !== undefined ||
    flags.minDesktopVersion !== undefined
  );
}

function inspectSource(source: string): { mode: HxcSourceMode } {
  let info;
  try {
    info = statSync(source);
  } catch (cause) {
    throw new CategoryPackageError(source, "path cannot be read", cause);
  }
  if (info.isDirectory())
    return { mode: existsSync(join(source, "manifest.json")) ? "folder-manifest" : "folder" };
  if (info.isFile()) return { mode: "archive" };
  throw new CategoryPackageError(source, "expected a file or directory");
}

function assertFlagsForMode(mode: HxcSourceMode, flags: HxcSourceFlags) {
  if (mode === "folder") {
    if (flags.categoryId === undefined)
      throw new UsageError("--category=<id> is required for a source folder without manifest.json");
    return;
  }
  if (hasIdentityFlags(flags))
    throw new UsageError(
      mode === "folder-manifest"
        ? "category, version, and min-desktop flags apply only to source folders without manifest.json"
        : "category, version, and min-desktop flags apply only to source folders",
    );
}

async function resolveSource(source: string, mode: HxcSourceMode, flags: HxcSourceFlags) {
  const input = await resolveCategoryPreviewInput(
    source,
    mode === "folder"
      ? {
          categoryId: flags.categoryId,
          resourceVersion: flags.resourceVersion,
          minDesktopVersion: flags.minDesktopVersion,
        }
      : {},
  );
  if (mode === "archive") await CategoryFormat.read(input.bytes, input.identity);
  return input;
}

function assertOutputOutsideSource(source: string, mode: HxcSourceMode, output: string) {
  if (mode === "archive") return;
  const relative = relativePath(resolve(source), resolve(output));
  const inside =
    relative === "" ||
    (relative !== ".." && !relative.startsWith(`..${pathSep}`) && !isAbsolutePath(relative));
  if (inside) throw new UsageError("--out must be outside the source folder");
}

function emitErrorDetails(stderr: (line: string) => void, details: ErrorDetails) {
  stderr(details.message);
  for (const cause of details.causes ?? []) stderr(`  caused by: ${cause}`);
}

function defaultStdout(line: string) {
  process.stdout.write(`${line}\n`);
}

function defaultStderr(line: string) {
  process.stderr.write(`${line}\n`);
}

function defaultOpenFile(path: string, platform: NodeJS.Platform) {
  const command = platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";
  const args = platform === "win32" ? ["/c", "start", "", path] : [path];
  const child = spawn(command, args, { stdio: "ignore", detached: true });
  child.on("error", () => {});
  child.unref();
}

function sourceSignature(source: string): string | undefined {
  try {
    const info = statSync(source);
    if (info.isFile()) return `f:${info.mtimeMs}:${info.size}`;
    if (!info.isDirectory()) return undefined;
    const parts: string[] = [];
    const walk = (directory: string, prefix: string) => {
      const names = readdirSync(directory).sort((left, right) =>
        left < right ? -1 : left > right ? 1 : 0,
      );
      for (const name of names) {
        const absolute = join(directory, name);
        const relative = prefix ? `${prefix}/${name}` : name;
        const child = lstatSync(absolute);
        if (child.isSymbolicLink()) {
          parts.push(`${relative}:link`);
          continue;
        }
        if (child.isDirectory()) {
          walk(absolute, relative);
          continue;
        }
        parts.push(`${relative}:${child.mtimeMs}:${child.size}`);
      }
    };
    walk(source, "");
    return parts.join("|");
  } catch {
    return undefined;
  }
}

function defaultWatchSource(source: string, onChange: () => void, interval = 250): () => void {
  let previous = sourceSignature(source);
  const timer = setInterval(() => {
    const next = sourceSignature(source);
    if (next === undefined) return;
    if (previous !== undefined && next !== previous) onChange();
    previous = next;
  }, interval);
  return () => clearInterval(timer);
}

function delay(ms: number) {
  return new Promise<void>((resolveDelay) => setTimeout(resolveDelay, ms));
}

function defaultOpenUrl(url: string, deps: HxcCliDependencies): Promise<void> {
  const platform = deps.platform ?? process.platform;
  const command = platform === "darwin" ? "open" : platform === "win32" ? "cmd" : "xdg-open";
  const args =
    platform === "darwin" ? ["-g", url] : platform === "win32" ? ["/c", "start", "", url] : [url];
  const env = { ...(deps.env ?? process.env) };
  delete env.ELECTRON_RUN_AS_NODE;
  return new Promise((resolveOpen, rejectOpen) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"], env });
    let output = "";
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      if (output.length < 4096) output += chunk;
    });
    child.once("error", (error) => {
      rejectOpen(new Error(`Could not open the HighTex Desktop URL: ${error.message}`));
    });
    child.once("close", (code) => {
      if (code === 0) {
        resolveOpen();
        return;
      }
      const detail = output.trim() ? `: ${output.trim()}` : "";
      rejectOpen(
        new Error(
          `Could not open the HighTex Desktop URL (${command} exited with code ${code ?? "unknown"})${detail}`,
        ),
      );
    });
  });
}

export function previewCompileRequest(
  invocation: HxcAppInvocation,
  resultPath: string,
): HxcCliCompileRequest {
  const base = {
    version: 1 as const,
    command: "compile" as const,
    documentId: invocation.documentId,
    source: resolve(invocation.source),
    output: resolve(invocation.output),
    resultPath: resolve(resultPath),
    ...(invocation.watermark && { watermark: true }),
  };
  if (invocation.mode !== "folder") return { ...base, mode: invocation.mode };
  if (invocation.categoryId === undefined)
    throw new Error("--category=<id> is required for a source folder without manifest.json");
  return {
    ...base,
    mode: "folder",
    categoryId: invocation.categoryId,
    resourceVersion: invocation.resourceVersion ?? "0.0.0-dev",
    ...(invocation.minDesktopVersion !== undefined && {
      minDesktopVersion: invocation.minDesktopVersion,
    }),
  };
}

export function documentsRequest(resultPath: string): HxcCliDocumentsRequest {
  return { version: 1, command: "documents", resultPath: resolve(resultPath) };
}

async function requestApp<T>(options: {
  command: HxcCliRequest["command"];
  createRequest: (resultPath: string) => HxcCliRequest;
  deps: HxcCliDependencies;
  signal?: AbortSignal;
  timeoutMs: number;
  timeoutMessage: (seconds: number) => string;
  cancelledMessage: string;
}): Promise<T> {
  const id = randomUUID();
  const tempDir = resolve(options.deps.tempDir ?? tmpdir());
  const requestPath = join(tempDir, `hightex-hxc-request-${id}.json`);
  const resultPath = join(
    tempDir,
    `${options.command === "documents" ? "hightex-hxc-documents" : "hightex-hxc-result"}-${id}.json`,
  );
  rmSync(requestPath, { force: true });
  rmSync(resultPath, { force: true });
  writeFileSync(requestPath, JSON.stringify(options.createRequest(resultPath)), "utf8");
  try {
    const openUrl =
      options.deps.openUrl ?? ((url: string) => defaultOpenUrl(url, options.deps));
    await openUrl(buildHxcCliRequestUrl(requestPath));
    const started = Date.now();
    while (true) {
      if (options.signal?.aborted) throw new Error(options.cancelledMessage);
      if (existsSync(resultPath)) {
        try {
          return JSON.parse(readFileSync(resultPath, "utf8")) as T;
        } catch {}
      }
      if (Date.now() - started > options.timeoutMs)
        throw new Error(options.timeoutMessage(Math.round(options.timeoutMs / 1000)));
      await delay(50);
    }
  } finally {
    rmSync(requestPath, { force: true });
    rmSync(resultPath, { force: true });
  }
}

async function previewViaApp(
  invocation: HxcAppInvocation,
  deps: HxcCliDependencies,
  signal: AbortSignal,
): Promise<CategoryCompileResult> {
  return await requestApp<CategoryCompileResult>({
    command: "compile",
    createRequest: (resultPath) => previewCompileRequest(invocation, resultPath),
    deps,
    signal,
    timeoutMs: deps.resultTimeoutMs ?? 120_000,
    timeoutMessage: (seconds) =>
      `Timed out waiting for the Desktop preview after ${seconds}s. Make sure HighTex Desktop is open and supports hightex:// CLI requests.`,
    cancelledMessage: "Preview cancelled",
  });
}

async function documentsViaApp(deps: HxcCliDependencies): Promise<HxcDocumentsResult> {
  return await requestApp<HxcDocumentsResult>({
    command: "documents",
    createRequest: (resultPath) => documentsRequest(resultPath),
    deps,
    signal: deps.signal,
    timeoutMs: deps.resultTimeoutMs ?? 10_000,
    timeoutMessage: (seconds) =>
      `Timed out waiting for HighTex Desktop documents after ${seconds}s. Make sure HighTex Desktop is open and supports hightex:// CLI requests.`,
    cancelledMessage: "Document list cancelled",
  });
}

class DevPreviewRunner {
  private queue: Promise<void> = Promise.resolve();
  private pending = false;
  private closed = false;
  private opened = false;
  private output: string | undefined;
  private readonly stdout: (line: string) => void;
  private readonly stderr: (line: string) => void;

  constructor(
    private readonly source: string,
    private readonly mode: HxcSourceMode,
    private readonly flags: HxcSourceFlags,
    private readonly documentId: string,
    private readonly outOption: string | undefined,
    private readonly open: boolean,
    private readonly watermark: boolean,
    private readonly deps: HxcCliDependencies,
    private readonly signal: AbortSignal,
  ) {
    this.stdout = deps.stdout ?? defaultStdout;
    this.stderr = deps.stderr ?? defaultStderr;
  }

  request() {
    if (this.closed) return;
    this.pending = true;
    this.queue = this.queue.then(async () => {
      while (this.pending && !this.closed) {
        this.pending = false;
        await this.renderOnce();
      }
    });
  }

  async close() {
    this.closed = true;
    this.pending = false;
    await this.queue.catch(() => {});
  }

  private outputPath(categoryId: number) {
    if (this.output !== undefined) return this.output;
    if (this.outOption !== undefined) {
      this.output = resolve(this.outOption);
    } else {
      this.output = join(
        this.deps.tempDir ?? tmpdir(),
        "hightex-hxc-preview",
        `${categoryId}-${this.documentId}.pdf`,
      );
    }
    assertOutputOutsideSource(this.source, this.mode, this.output);
    return this.output;
  }

  private async renderOnce() {
    try {
      const input = await resolveSource(this.source, this.mode, this.flags);
      const output = this.outputPath(input.identity.categoryId);
      mkdirSync(dirname(output), { recursive: true });
      const invocation: HxcAppInvocation = {
        documentId: this.documentId,
        source: this.source,
        mode: this.mode,
        output,
        ...(this.watermark && { watermark: true }),
        ...(this.mode === "folder" && {
          categoryId: this.flags.categoryId,
          resourceVersion: this.flags.resourceVersion,
          minDesktopVersion: this.flags.minDesktopVersion,
        }),
      };
      const result = this.deps.invokeApp
        ? await this.deps.invokeApp(invocation)
        : await previewViaApp(invocation, this.deps, this.signal);
      if (!result.ok) {
        const error = result.error ?? { message: "Compile failed without error details" };
        emitErrorDetails(this.stderr, error);
        return;
      }
      this.stdout(`Saved ${output}`);
      if (this.open && !this.opened) {
        this.opened = true;
        try {
          const opener =
            this.deps.openFile ??
            ((path: string) => defaultOpenFile(path, this.deps.platform ?? process.platform));
          opener(output);
        } catch (error) {
          this.stderr(`Could not open PDF: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } catch (error) {
      if (this.closed || this.signal.aborted) return;
      emitErrorDetails(this.stderr, describeError(error));
    }
  }
}

async function runValidate(
  source: string,
  flags: HxcSourceFlags,
  json: boolean,
  stdout: (line: string) => void,
  stderr: (line: string) => void,
): Promise<number> {
  try {
    const { mode } = inspectSource(source);
    assertFlagsForMode(mode, flags);
    const input = await resolveSource(source, mode, flags);
    if (json) {
      stdout(
        JSON.stringify({
          ok: true,
          command: "validate",
          categoryId: input.identity.categoryId,
          resourceVersion: input.identity.resourceVersion,
          digest: input.identity.digest,
          bytes: input.bytes.byteLength,
        }),
      );
    } else {
      stdout(
        `OK category ${input.identity.categoryId}@${input.identity.resourceVersion} sha256:${input.identity.digest}`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      stderr(error.message);
      return 2;
    }
    const details = describeError(error);
    if (json) stdout(JSON.stringify({ ok: false, command: "validate", error: details }));
    else emitErrorDetails(stderr, details);
    return 1;
  }
}

async function runDocuments(
  parsed: ParsedCommand,
  deps: HxcCliDependencies,
): Promise<number> {
  const stdout = deps.stdout ?? defaultStdout;
  const stderr = deps.stderr ?? defaultStderr;
  const json = parsed.flags.has("json");
  const fail = (details: ErrorDetails) => {
    if (json) stdout(JSON.stringify({ ok: false, command: "documents", error: details }));
    else emitErrorDetails(stderr, details);
    return 1;
  };
  try {
    const result = deps.queryAppDocuments
      ? await deps.queryAppDocuments()
      : await documentsViaApp(deps);
    if (!result || result.ok !== true) {
      return fail(result?.error ?? { message: "Could not read documents from HighTex Desktop" });
    }
    const documents: HxcCollectedDocument[] = [];
    for (const document of Array.isArray(result.documents) ? result.documents : []) {
      if (!document || typeof document.id !== "string" || !document.id.trim()) continue;
      const id = document.id.trim();
      documents.push({
        id,
        title: typeof document.title === "string" ? document.title : "",
        ...(typeof document.updatedAt === "string" ? { updatedAt: document.updatedAt } : {}),
      });
    }
    if (json) {
      stdout(JSON.stringify({ ok: true, command: "documents", documents }));
    } else if (documents.length === 0) {
      stdout("No documents available.");
    } else {
      for (const document of documents)
        stdout(`${document.id}\t${document.title || "Untitled"}`);
    }
    return 0;
  } catch (error) {
    return fail(describeError(error));
  }
}

async function runDev(
  source: string,
  flags: HxcSourceFlags,
  parsed: ParsedCommand,
  deps: HxcCliDependencies,
): Promise<number> {
  const stdout = deps.stdout ?? defaultStdout;
  const stderr = deps.stderr ?? defaultStderr;
  let mode: HxcSourceMode;
  try {
    mode = inspectSource(source).mode;
    assertFlagsForMode(mode, flags);
    const documentId = parsed.values.document;
    if (documentId === undefined) throw new UsageError("--document=<id> is required for dev");
    const preview = parsed.values.preview ?? "pdf";
    if (!["html", "pdf"].includes(preview)) throw new UsageError("--preview must be html or pdf");
    const json = parsed.flags.has("json");
    if (json && (preview !== "html" || parsed.flags.has("open") || !parsed.values.out?.endsWith(".json")))
      throw new UsageError("dev --json requires --preview=html --out=<file.json> without --open");
    const outOption = parsed.values.out;
    if (outOption !== undefined) assertOutputOutsideSource(source, mode, outOption);
    const controller = new AbortController();
    const signal = deps.signal ?? controller.signal;
    const cleanupSignals: (() => void)[] = [];
    if (!deps.signal) {
      const stop = () => controller.abort();
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
      cleanupSignals.push(() => {
        process.removeListener("SIGINT", stop);
        process.removeListener("SIGTERM", stop);
      });
    }
    if (preview === "html") {
      try {
        const output = resolve(outOption ?? join(deps.tempDir ?? tmpdir(), "hightex-hxc-preview",
          documentId.replace(/[^a-zA-Z0-9_-]/g, "_") + ".html"));
        if (!json && !/\.html?$/i.test(output)) throw new UsageError("HTML preview requires an .html output");
        if (output === resolve(source)) throw new UsageError("Preview output cannot replace its source");
        assertOutputOutsideSource(source, mode, output);
        const invocation: HxcAppInvocation = {
          documentId, source, mode, output, ...flags, watermark: parsed.flags.has("watermark"),
        };
        if (!json) stdout(`Watching ${source}`);
        return await runLivePreview({
          documentId, output, json, stdout, stderr, deps, signal,
          open: parsed.flags.has("open")
            ? deps.openFile ?? ((path) => defaultOpenFile(path, deps.platform ?? process.platform))
            : undefined,
          watch: (callback) => deps.watchSource?.(source, callback) ?? defaultWatchSource(source, callback, 125),
          connect: (directory) => requestApp({
            command: "preview", deps: { ...deps, tempDir: directory }, signal,
            createRequest: (resultPath) => {
              const { output: _output, ...request } = previewCompileRequest(invocation, resultPath);
              return { ...request, command: "preview" };
            },
            timeoutMs: deps.resultTimeoutMs ?? 35_000,
            timeoutMessage: () => "HTML preview unavailable. Update or start HighTex Desktop, or choose PDF preview.",
            cancelledMessage: "Preview cancelled",
          }),
          pdf: (path) => previewViaApp({ ...invocation, output: path }, deps, signal),
        });
      } finally {
        for (const cleanup of cleanupSignals) cleanup();
      }
    }
    const runner = new DevPreviewRunner(
      source,
      mode,
      flags,
      documentId,
      outOption,
      parsed.flags.has("open"),
      parsed.flags.has("watermark"),
      deps,
      signal,
    );
    const debounceMs = deps.debounceMs ?? 150;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        runner.request();
      }, debounceMs);
    };
    stdout(`Watching ${source}`);
    const stopWatch = (deps.watchSource ?? defaultWatchSource)(source, schedule);
    runner.request();
    await new Promise<void>((resolveDone) => {
      if (signal.aborted) {
        resolveDone();
        return;
      }
      signal.addEventListener("abort", () => resolveDone(), { once: true });
    });
    if (timer !== undefined) clearTimeout(timer);
    stopWatch();
    for (const cleanup of cleanupSignals) cleanup();
    await runner.close();
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      stderr(error.message);
      return 2;
    }
    const details = describeError(error);
    emitErrorDetails(stderr, details);
    return 1;
  }
}

async function runRemote(command: RemoteCommand, tokens: string[], deps: HxcCliDependencies) {
  const stdout = deps.stdout ?? defaultStdout;
  const stderr = deps.stderr ?? defaultStderr;
  const json = tokens.includes("--json");
  try {
    const parsed = parseCommandArguments(command, tokens);
    const flags = readSourceFlags(parsed);
    let input;
    if (command === "upload") {
      if (parsed.positionals.length !== 1) throw new UsageError("Provide one HXC source folder or .hxc file");
      const [source] = parsed.positionals;
      const { mode } = inspectSource(source);
      if (mode === "folder") {
        assertFlagsForMode(mode, flags);
        if (!flags.resourceVersion)
          throw new UsageError("Pass --version for a source folder without manifest.json");
        input = await resolveSource(source, mode, flags);
      } else {
        const original = await resolveSource(source, mode, {});
        if (flags.categoryId && flags.categoryId !== original.identity.categoryId)
          throw new UsageError("--category does not match the HXC manifest");
        input = await prepareUpload(original, flags.resourceVersion, flags.minDesktopVersion);
      }
    } else if (parsed.positionals.length) {
      throw new UsageError(command + " does not accept positional arguments");
    }
    const category = input?.identity.categoryId ?? flags.categoryId;
    if (!category) throw new UsageError("Pass --category=<id>");
    const result = await remoteHxc(command, category, parsed.values, parsed.flags.has("activate"), input, {
      env: deps.env ?? process.env, signal: deps.signal, fetcher: deps.fetcher,
    });
    stdout(JSON.stringify({ ok: true, command, ...result }, null, json ? undefined : 2));
    if (!json) {
      const args = "--category=" + category;
      if (command === "upload") {
        if (result.minDesktopVersion) stdout("bun run hxc:review " + args + " --revision=" + result.revision);
        else stdout("Draft saved. Upload again with --min-desktop and --revision=" + result.revision + " before review.");
      }
      if (command === "review") {
        if (result.latestOnly) stdout("Publishing activates this package and removes previous releases.");
        stdout("bun run hxc:publish " + args + " --revision=" + result.revision +
          " --digest=" + result.digest + " --previous=" + result.previous + (result.latestOnly ? " --activate" : ""));
      }
      if (command === "publish" && !result.activated)
        stdout("bun run hxc:activate " + args + " --digest=" + result.digest + " --previous=" + parsed.values.previous);
    }
    return 0;
  } catch (error) {
    const details = describeError(error);
    if (json) stdout(JSON.stringify({ ok: false, command, error: details }));
    else emitErrorDetails(stderr, details);
    return error instanceof UsageError ? 2 : 1;
  }
}

export async function runHxcCli(
  argv: string[],
  deps: HxcCliDependencies = {},
): Promise<number> {
  const stdout = deps.stdout ?? defaultStdout;
  const stderr = deps.stderr ?? defaultStderr;
  const [command, ...tokens] = argv;
  if (command === undefined || command === "-h" || command === "--help") {
    for (const line of usage) stdout(line);
    return 0;
  }
  if (!Object.prototype.hasOwnProperty.call(commandSpec, command)) {
    stderr(`Unknown command: ${command}`);
    stderr("Run with --help for usage.");
    return 2;
  }
  if (tokens.some((token) => token === "-h" || token === "--help")) {
    for (const line of usage) stdout(line);
    return 0;
  }
  if (Object.prototype.hasOwnProperty.call(remoteCommands, command))
    return runRemote(command as RemoteCommand, tokens, deps);
  if (command === "documents") {
    let parsed: ParsedCommand;
    try {
      parsed = parseCommandArguments(command, tokens);
    } catch (error) {
      if (error instanceof UsageError) {
        stderr(error.message);
        return 2;
      }
      throw error;
    }
    if (parsed.positionals.length > 0) {
      stderr("documents does not accept positional arguments");
      return 2;
    }
    return await runDocuments(parsed, deps);
  }
  let parsed: ParsedCommand;
  let flags: HxcSourceFlags;
  try {
    parsed = parseCommandArguments(command, tokens);
    flags = readSourceFlags(parsed);
  } catch (error) {
    if (error instanceof UsageError) {
      stderr(error.message);
      return 2;
    }
    throw error;
  }
  if (parsed.positionals.length === 0) {
    stderr("Missing HXC source folder or .hxc file");
    return 2;
  }
  if (parsed.positionals.length > 1) {
    stderr("Provide a single HXC source folder or .hxc file");
    return 2;
  }
  const source = parsed.positionals[0];
  if (!source.trim()) {
    stderr("Missing HXC source folder or .hxc file");
    return 2;
  }
  if (command === "validate") {
    return await runValidate(source, flags, parsed.flags.has("json"), stdout, stderr);
  }
  return await runDev(source, flags, parsed, deps);
}

if (import.meta.main) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  process.exitCode = await runHxcCli(process.argv.slice(2), { signal: controller.signal });
}
