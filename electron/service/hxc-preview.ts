import { BrowserWindow } from "electron";
import { randomUUID } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, unwatchFile, watchFile } from "node:fs";
import { basename, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import type { HxcPreviewRequest } from "../../shared/hxc-cli";
import { describeError } from "../../src/exception/error-description";
import { Application } from "../main/application";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { EditorWindow } from "../windows/editor-window";
import { resolveCategoryPreviewInput } from "../utilities/category-preview-input";
import { CLIService, writeCliResult } from "./cli-service";

/** The CLI leases a private directory for each preview.
 * Once bound to a workspace and authenticated renderer, only the revision and section may change. */
export async function startHxcPreview(request: HxcPreviewRequest, owner: BrowserWindow) {
  const directory = dirname(request.resultPath);
  if (realpathSync(dirname(directory)) !== realpathSync(tmpdir()) ||
      !/^hightex-hxc-live-[\w-]+$/.test(basename(directory)) ||
      !lstatSync(directory).isDirectory()) throw Error("Invalid HXC session directory");
  const state = join(directory, "state.json");
  const workspace = WorkspaceRuntime.profile?.id;
  const documents = await new CLIService([], owner, { setExitCode: false }).getDocuments();
  if (!documents.some((item) => item.id === request.documentId))
    throw Error("Preview document unavailable in the active workspace");
  if (owner.isDestroyed() || workspace !== WorkspaceRuntime.profile?.id ||
      WorkspaceRuntime.switching || !lstatSync(state).isFile())
    throw Error("HXC workspace changed or the preview session closed");
  const token = randomUUID();
  const win = new BrowserWindow({
    show: false, width: 1280, height: 2000, backgroundColor: "#fff",
    webPreferences: {
      preload: Application.instance.preloadEntry, contextIsolation: true, backgroundThrottling: false,
    },
  });
  const { webContents } = win;
  const channel = `hxc:render:${token}`;
  let revision = 0;
  let digest: string | undefined;
  let ready = false;
  let closed = false;
  let started = 0;
  let validation = 0;
  let expired = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const current = () => !closed && !owner.isDestroyed() &&
    workspace === WorkspaceRuntime.profile?.id && !WorkspaceRuntime.switching;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    clearInterval(lease);
    unwatchFile(state, refresh);
    owner.removeListener("closed", ownerClosed);
    if (!win.isDestroyed()) win.destroy();
  };
  const fail = (error: unknown) => {
    if (closed) return;
    clearTimeout(timeout);
    digest = undefined;
    try {
      writeCliResult(join(directory, "error.json"), { revision, error: describeError(error) });
    } catch {
      close(); // The owner may have already removed the session directory.
    }
  };
  const fatal = (error: unknown) => {
    if (closed) return;
    try {
      writeCliResult(ready ? join(directory, "closed.json") : request.resultPath,
        { ok: false, error: describeError(error) });
    } catch { /* CLI already stopped. */ } finally { close(); }
  };
  const ownerClosed = () => fatal(Error("Desktop workspace closed. Restart live preview."));
  async function refresh() {
    if (!current()) return ownerClosed();
    let next: number | undefined;
    try {
      const info = lstatSync(state);
      if (!info.isFile() || info.size > 4096) throw Error("Invalid HXC session state");
      const control = JSON.parse(readFileSync(state, "utf8"));
      next = control.revision;
      if (typeof next !== "number" || !Number.isSafeInteger(next) || next <= revision) return;
      if (control.section !== undefined && typeof control.section !== "string")
        throw Error("Invalid HXC section");
      revision = next;
      digest = undefined;
      expired = false;
      started = Date.now();
      clearTimeout(timeout);
      webContents.send(channel, { revision });
      timeout = setTimeout(() => {
        expired = true;
        webContents.send(channel, { revision });
        fail(Error("Timed out while rendering HXC preview"));
      }, 120_000);
      const archive = await resolveCategoryPreviewInput(request.source, request);
      if (!current() || expired || revision !== next) return;
      validation = Date.now() - started;
      await EditorWindow.flush(request.documentId, 120_000);
      if (!current() || expired || revision !== next) return;
      digest = archive.identity.digest;
      webContents.send(channel, { revision, section: control.section, archive });
    } catch (error) {
      if (next === undefined && (error as NodeJS.ErrnoException).code === "ENOENT") return close();
      if (next === undefined || next === revision) fail(error);
    }
  }
  const lease = setInterval(() => {
    try {
      if (!current()) return ownerClosed();
      if (Date.now() - lstatSync(state).mtimeMs > 45_000) close();
    } catch { close(); }
  }, 10_000);
  owner.once("closed", ownerClosed);
  win.once("closed", () => fatal(Error("Live preview window closed")));
  webContents.once("render-process-gone", (_event, details) =>
    fatal(Error(`Live preview renderer stopped (${details.reason})`)),
  );
  webContents.ipc.handle("hxc:frame", (event, key, frame: HxcPreviewReply) => {
    if (event.senderFrame !== webContents.mainFrame || key !== token || !current())
      throw Error("HXC session mismatch");
    if (frame.revision !== revision || !digest) return;
    try {
      if ("error" in frame) {
        clearTimeout(timeout);
        digest = undefined;
        writeCliResult(join(directory, "error.json"), frame);
        return;
      }
      if (frame.documentId !== request.documentId || frame.digest !== digest)
        return fail(Error("HXC preview source changed during render"));
      frame.timings.validation = validation;
      frame.timings.desktop = Date.now() - started;
      writeCliResult(join(directory, frame.partial ? "section.json" : "document.json"), frame);
      if (!frame.partial) {
        clearTimeout(timeout);
        digest = undefined;
      }
    } catch (error) { fail(error); }
  });
  webContents.ipc.on("hxc:ready", (event, key) => {
    if (ready || !current() || key !== token || event.senderFrame !== webContents.mainFrame) return;
    ready = true;
    clearTimeout(timeout);
    try {
      writeCliResult(request.resultPath, { ok: true });
      watchFile(state, { interval: 60 }, refresh);
      void refresh();
    } catch (error) { fatal(error); }
  });
  const query = new URLSearchParams({ printRequest: token, hxcLive: "1" });
  const route = `document/${encodeURIComponent(request.documentId)}/print${request.watermark ? "/true" : ""}?${query}`;
  timeout = setTimeout(() => fatal(Error("HXC renderer did not start")), 30_000);
  try {
    await win.loadURL(Application.instance.resolveRendererUrl(route));
  } catch (error) {
    close();
    throw error;
  }
}
