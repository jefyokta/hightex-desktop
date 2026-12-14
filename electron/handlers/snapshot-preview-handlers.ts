import { IPCMain } from "../utilities/ipc-main";
import { SnapshotPDFService } from "../service/snapshot-pdf-service";
import { LoggerService } from "../service/logger-service";

/** One viewer per main window. The renderer can request export only by its active handle. */
export class SnapshotPreviewHandlers {
  private static readonly active = new WeakMap<Electron.WebContents, SnapshotPreviewHandlers>();
  private readonly task = new AbortController();
  private readonly service = new SnapshotPDFService();
  private payload?: SnapshotPDFPayload;
  private saving = false;

  static register() {
    IPCMain.handle("hightex:snapshot:preview", (event, request: string, input: SnapshotPDFInput) => {
      if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame ||
          typeof request !== "string" || !request || request.length > 128) throw Error("forbidden");
      this.active.get(event.sender)?.release();
      return new SnapshotPreviewHandlers(event.sender, request, input).open();
    });
    IPCMain.handle("hightex:snapshot:release", (event, request: string) => {
      const session = this.active.get(event.sender);
      if (session?.request === request && event.senderFrame === event.sender.mainFrame)
        session.release();
    });
    IPCMain.handle("hightex:snapshot:pdf", (event, request: string) => {
      const session = this.active.get(event.sender);
      if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) throw Error("forbidden");
      if (!session || session.request !== request) return { error: "session_changed" };
      return session.export();
    });
  }

  private constructor(
    private readonly owner: Electron.WebContents,
    private readonly request: string,
    private readonly input: SnapshotPDFInput,
  ) {
    SnapshotPreviewHandlers.active.set(owner, this);
    owner.once("destroyed", this.release);
    owner.once("render-process-gone", this.release);
    owner.on("did-start-navigation", this.navigate);
  }

  private readonly navigate = (_: Electron.Event, _url: string, inPlace: boolean, main: boolean) => {
    if (main && !inPlace) this.release();
  };

  private readonly release = () => {
    if (this.task.signal.aborted) return;
    SnapshotPreviewHandlers.active.delete(this.owner);
    this.owner.off("destroyed", this.release);
    this.owner.off("render-process-gone", this.release);
    this.owner.off("did-start-navigation", this.navigate);
    this.payload = undefined;
    this.task.abort();
  };

  private async open(): Promise<SnapshotPreviewResult> {
    try {
      const payload = await this.service.capture(this.input, this.task.signal);
      this.task.signal.throwIfAborted();
      this.payload = payload;
      return { snapshot: payload.snapshot, format: payload.format };
    } catch (cause) {
      if (!this.task.signal.aborted) LoggerService.write(cause, "submission:preview");
      this.release();
      if (cause instanceof Error && cause.cause && typeof cause.cause === "object" &&
          "error" in cause.cause && typeof cause.cause.error === "string")
        return cause.cause as SnapshotPreviewFailure;
      return { error: cause instanceof Error ? cause.message : "preview_failed" };
    }
  }

  private async export() {
    if (!this.payload || this.saving) throw Error("preview_unavailable");
    this.saving = true;
    try {
      return await this.service.export(this.input, this.payload, this.task.signal);
    } catch (cause) {
      if (this.task.signal.aborted) return null;
      if (cause instanceof Error && [
        "forbidden", "not_authenticated", "session_changed", "integrity_failed", "not_found", "request_failed", "invalid_response",
      ].includes(cause.message)) {
        if (cause.message !== "request_failed" && cause.message !== "invalid_response") this.release();
        return { error: cause.message };
      }
      throw cause;
    } finally {
      this.saving = false;
    }
  }
}
