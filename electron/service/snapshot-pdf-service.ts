import { BrowserWindow, dialog, ipcMain } from "electron";
import { randomUUID, createHash } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ConfigService } from "./config-service";
import { EditorPDFExperimentalService } from "./editor-pdf-experimental-service";
import { PDFDocument } from "pdf-lib";
import { Application } from "../main/application";
import { submissionService } from "./submission-service";

export class SnapshotPDFService {
  private get timeout() {
    const value = Number(ConfigService.get().export.exportTimeout);
    return Number.isFinite(value) && value > 0 ? value : 120000;
  }
  private readonly printer = new EditorPDFExperimentalService();

  private assertSession(input: SnapshotPDFInput) {
    if (input.source.kind !== "submission") return;
    const context = submissionService.context();
    if (
      !context.ok ||
      context.data.sessionId !== input.source.session.sessionId ||
      context.data.accountId !== input.source.session.accountId
    )
      throw Error("session_changed");
  }
  private async verify(input: SnapshotPDFInput) {
    if (
      (input.source.kind !== "local" && input.source.kind !== "submission") ||
      !(input.file instanceof Uint8Array) ||
      input.file.byteLength > 64 * 1024 * 1024 ||
      !input.documentId ||
      input.documentId.length > 256
    )
      throw Error("invalid_archive");
    this.assertSession(input);
    const sha256 = createHash("sha256").update(input.file).digest("hex");
    if (input.source.kind === "submission") {
      const result = await submissionService.file({
        ...input.source,
        sessionId: input.source.session.sessionId,
      });
      if (!result.ok) throw Error(result.error.code);
      if (result.data.sha256 !== sha256 || input.source.sha256 !== sha256)
        throw Error("integrity_failed");
    }
    this.assertSession(input);
    return sha256;
  }

  async capture(input: SnapshotPDFInput, signal: AbortSignal) {
    const sha256 = await this.verify(input);
    signal.throwIfAborted();
    const request = randomUUID();
    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 2000,
      webPreferences: {
        preload: Application.instance.preloadEntry,
        contextIsolation: true,
        backgroundThrottling: false,
      },
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let result: (
      event: Electron.IpcMainEvent,
      nonce: string,
      payload: SnapshotPDFPayload,
    ) => void;
    let failed: (
      event: Electron.IpcMainEvent,
      nonce: string,
      failure: SnapshotPreviewFailure,
    ) => void;
    const abort = () => { if (!win.isDestroyed()) win.destroy(); };
    signal.addEventListener("abort", abort, { once: true });
    try {
      const payload = await new Promise<SnapshotPDFPayload>(
        (resolve, reject) => {
          const belongs = (
            event: Pick<Electron.IpcMainEvent, "sender" | "senderFrame">,
            nonce: string,
          ) =>
            event.sender === win.webContents &&
            event.senderFrame?.processId ===
              win.webContents.mainFrame.processId &&
            event.senderFrame?.routingId ===
              win.webContents.mainFrame.routingId &&
            nonce === request;
          let initialized = false;
          ipcMain.handle(`snapshot:pdf:init:${request}`, (event) => {
            if (initialized || !belongs(event, request)) throw Error("forbidden");
            initialized = true;
            this.assertSession(input);
            return input;
          });
          result = (event, nonce, value) => {
            if (belongs(event, nonce)) resolve(value);
          };
          failed = (event, nonce, failure) => {
            if (belongs(event, nonce)) reject(new Error(failure.error, { cause: failure }));
          };
          ipcMain.on("snapshot:pdf:result", result);
          ipcMain.on("snapshot:pdf:error", failed);
          timer = setTimeout(() => reject(Error("pdf_timeout")), this.timeout);
          win.webContents.once("render-process-gone", () =>
            reject(Error("preview_failed")),
          );
          win.once("closed", () => reject(Error("preview_failed")));
          void win
            .loadURL(
              Application.instance.resolveRendererUrl(
                `/submission/print/${encodeURIComponent(input.documentId)}?pdf=1&request=${request}`,
              ),
            )
            .catch(reject);
        },
      );
      clearTimeout(timer);
      this.assertSession(input);
      if (payload.sha256 !== sha256 || payload.documentId !== input.documentId ||
          payload.snapshot.documentId !== input.documentId) throw Error("integrity_failed");
      payload.snapshot = this.printer.validate(payload.snapshot);
      return payload;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      ipcMain.removeHandler(`snapshot:pdf:init:${request}`);
      if (result!) ipcMain.removeListener("snapshot:pdf:result", result!);
      if (failed!) ipcMain.removeListener("snapshot:pdf:error", failed!);
      abort();
    }
  }

  async generate(input: SnapshotPDFInput, payload: SnapshotPDFPayload, signal: AbortSignal) {
    const sha256 = await this.verify(input);
    if (sha256 !== payload.sha256 || payload.documentId !== input.documentId)
      throw Error("integrity_failed");
    const bytes = await this.printer.generate(payload.snapshot, AbortSignal.any([
      signal, AbortSignal.timeout(this.timeout),
    ]));
    const pdf = await PDFDocument.load(bytes);
    pdf.setKeywords(payload.keywords);
    pdf.setSubject(
      JSON.stringify({
        kind: "snapshot",
        documentId: input.documentId,
        sha256,
        incomplete: payload.incomplete,
        ...(input.source.kind === "submission"
          ? {
              submissionId: input.source.submissionId,
              serverDocumentId: input.source.documentId,
            }
          : {}),
      }),
    );
    this.assertSession(input);
    return pdf.save();
  }

  async export(input: SnapshotPDFInput, payload: SnapshotPDFPayload, signal: AbortSignal) {
    this.assertSession(input);
    const chosen = await dialog.showSaveDialog({
      title: "Export PDF snapshot",
      defaultPath: join(
        ConfigService.get().export.saveFolder,
        input.source.kind === "submission"
          ? `submission-${String(input.source.submissionId).replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
          : "snapshot.pdf",
      ),
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (chosen.canceled || !chosen.filePath) return null;
    signal.throwIfAborted();
    const bytes = await this.generate(input, payload, signal);
    const temporary = join(dirname(chosen.filePath), `.hightex-review-${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, bytes, { signal, flag: "wx" });
      signal.throwIfAborted();
      this.assertSession(input);
      await rename(temporary, chosen.filePath);
    } finally {
      await rm(temporary, { force: true });
    }
    return { path: chosen.filePath };
  }
}
