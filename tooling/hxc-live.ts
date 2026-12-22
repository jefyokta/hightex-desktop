import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { describeError, type ErrorDetails } from "../src/exception/error-description";
import type { HxcCliDependencies } from "./hxc";
import { previewHtml } from "./vscode-hxc/viewer.cjs";

function publish(path: string, text: string) {
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, text, { mode: 0o600 });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

interface LiveOptions {
  documentId: string;
  output: string;
  json: boolean;
  open?: (path: string) => void;
  signal: AbortSignal;
  connect(directory: string): Promise<{ ok: boolean; error?: ErrorDetails }>;
  pdf(path: string): Promise<CategoryCompileResult>;
  watch(callback: () => void): () => void;
  stdout(line: string): void;
  stderr(line: string): void;
  deps: HxcCliDependencies;
}

/** Only the CLI watches source files. The renderer receives monotonically
 * increasing revisions even during slow document composition. */
export async function runLivePreview(options: LiveOptions) {
  const { output, json, deps, stdout, stderr } = options;
  const disconnected = new AbortController();
  const signal = AbortSignal.any([options.signal, disconnected.signal]);
  const parent = deps.tempDir ?? tmpdir();
  mkdirSync(parent, { recursive: true });
  mkdirSync(dirname(output), { recursive: true });
  const directory = mkdtempSync(join(parent, "hightex-hxc-live-"));
  const state = join(directory, "state.json");
  let section: string | undefined;
  let revision = 0, started = 0, complete = 0;
  let opened = false, printing = false, wrotePartial = false;
  const event = (type: string, fields: Record<string, unknown> = {}) => {
    if (json) stdout(JSON.stringify({ type, revision, ...fields }));
  };
  const error = (details: ErrorDetails) => {
    stderr([details.message, ...(details.causes ?? [])].join("\n"));
    event("error", { error: details });
  };
  const update = () => {
    if (signal.aborted) return;
    started = Date.now();
    publish(state, JSON.stringify({ revision: ++revision, section }));
    event("updating", { started });
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopWatch = options.watch(() => {
    clearTimeout(timer);
    timer = setTimeout(update, deps.debounceMs ?? 65);
  });
  const heartbeat = setInterval(() => {
    const now = new Date();
    if (existsSync(state)) utimesSync(state, now, now);
  }, 10_000);
  const control = json && !deps.watchSource ? createInterface({ input: process.stdin }) : undefined;
  control?.once("close", () => disconnected.abort());
  control?.on("line", (line) => {
    let action;
    try { action = JSON.parse(line); } catch { return; }
    if (action?.type === "section" && typeof action.id === "string") section = action.id;
    if (action?.type === "refresh") update();
    if (action?.type !== "pdf" || printing || signal.aborted) return;
    const requestRevision = revision;
    printing = true;
    const path = output.replace(/\.json$/i, ".pdf");
    event("printing");
    void options.pdf(path).then((result) => {
      if (!result.ok) throw Error(result.error?.message ?? "PDF generation failed");
      event("pdf", { path, revision: requestRevision });
    }).catch((cause) => {
      if (!signal.aborted) event("pdf-error", { revision: requestRevision, error: describeError(cause) });
    }).finally(() => { printing = false; });
  });
  try {
    update();
    const response = await options.connect(directory);
    if (!response.ok) {
      error(response.error ?? { message: "Cannot start HXC live preview" });
      return 1;
    }
    while (!signal.aborted) {
      const closed = join(directory, "closed.json");
      if (existsSync(closed)) throw Error(JSON.parse(readFileSync(closed, "utf8")).error.message);
      for (const name of ["section", "document", "error"]) {
        const path = join(directory, name + ".json");
        if (!existsSync(path)) continue;
        // Take ownership before reading so an arriving revision is never deleted.
        const incoming = join(directory, "incoming.json");
        renameSync(path, incoming);
        const raw = readFileSync(incoming, "utf8");
        rmSync(incoming);
        const frame: HxcPreviewReply = JSON.parse(raw);
        if (frame.revision !== revision || complete === revision) continue;
        if ("error" in frame) {
          complete = revision;
          error(frame.error);
          continue;
        }
        if (frame.documentId !== options.documentId || frame.partial !== (name === "section"))
          throw Error("Mismatched HXC live preview");
        if (!frame.partial) complete = revision;
        if (json) {
          publish(frame.partial ? output + ".partial" : output, raw);
          if (frame.partial) wrotePartial = true;
          event("frame", { partial: frame.partial, started, timings: frame.timings });
        } else if (!frame.partial) {
          publish(output, previewHtml(frame));
          stdout(`Saved ${output}`);
          if (options.open && !opened) {
            opened = true;
            options.open(output);
          }
        }
      }
      if (revision !== complete && Date.now() - started > 125_000)
        throw Error("Desktop preview stopped responding. Restart live preview.");
      await new Promise((resolve) => setTimeout(resolve, 45));
    }
    return 0;
  } catch (cause) {
    if (signal.aborted) return 0;
    error(describeError(cause));
    return 1;
  } finally {
    control?.close();
    clearInterval(heartbeat);
    clearTimeout(timer);
    stopWatch();
    rmSync(directory, { recursive: true, force: true });
    if (wrotePartial) rmSync(output + ".partial", { force: true });
  }
}
