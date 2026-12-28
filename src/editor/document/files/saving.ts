import { editorNotifications } from "@/editor/notifications";
import { documentDrafts } from "../../document-drafts";
import { observeDocumentSources } from "../../storage/document-source-observer";
import type { DocumentFileSource } from "./source";
import type { CapturedDocumentArchive } from "../../files";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import type { DocumentSaveState, EditingChapter, WriteDocumentArchive } from "./contracts";

function initialState(): DocumentSaveState {
  return { ready: false, missing: false, modified: true, saving: false };
}

/** The renderer session owns save state across chapters and both save entry points. */
export class DocumentSaving {
  private state: DocumentSaveState = initialState();
  private listeners = new Set<() => void>();
  private documentId?: string;
  private controller = new AbortController();
  private generation = 0;
  private editingChapter?: EditingChapter;

  constructor(
    private readonly files: Pick<
      DocumentFileSource,
      "status" | "bind" | "saved" | "reloadFromSource"
    >,
    private readonly writeArchive: WriteDocumentArchive,
  ) {}

  read = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(patch: Partial<DocumentSaveState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  watchChapter(chapter: EditingChapter) {
    this.editingChapter = chapter;
    return () => {
      if (this.editingChapter === chapter) this.editingChapter = undefined;
    };
  }

  async start(documentId: string, bytes: Uint8Array) {
    this.stop();
    this.documentId = documentId;
    const { signal } = this.controller;
    try {
      const status = await this.files.status(documentId, bytes);
      if (signal.aborted) return;
      this.update({ ...status, ready: true, externalChanged: false });
      if (signal.aborted) return;
      await this.observeChanges(documentId, signal).ready;
      if (!signal.aborted) await this.reconcile();
    } catch (error) {
      if (signal.aborted) return;
      this.stop();
      throw error;
    }
  }

  private observeChanges(documentId: string, signal: AbortSignal) {
    const observer = observeDocumentSources(
      [documentId],
      () => {
        if (signal.aborted) return;
        const wasClean = !this.state.modified;
        this.changed();
        // A restored source can race an earlier status read. Its committed database
        // notification must recheck the whole file, including other chapters/settings.
        // Ordinary keystrokes still only mark dirty; no archive export is performed.
        if (
          (wasClean || this.editingChapter?.isInitial()) &&
          !this.state.saving
        )
          void this.reconcile();
      },
      signal,
      { ignoreFileMetadata: true },
    );
    const offDocument = editorNotifications.on("document:updated", ({ document }) => {
      if (document.id === documentId) {
        this.update({ path: document.file });
        void this.reconcile();
      }
    });
    const offDraft = editorNotifications.on(
      "document:draft-changed",
      ({ documentId: id, pending }) => {
        if (id !== documentId) return;
        if (pending) this.changed();
        else
          queueMicrotask(() => {
            if (!signal.aborted && !documentDrafts.has(id)) void this.reconcile();
          });
      },
    );
    signal.addEventListener("abort", () => {
      offDocument();
      offDraft();
    }, { once: true });
    return observer;
  }

  changed() {
    this.generation++;
    if (!this.state.modified) this.update({ modified: true });
  }

  async reconcile() {
    const id = this.documentId;
    if (!id || !this.state.ready) return;
    const generation = ++this.generation;
    try {
      const status = await this.files.status(
        id,
        undefined,
        this.editingChapter?.snapshot(),
      );
      if (this.documentId === id && generation === this.generation)
        this.update(status);
    } catch (error) {
      if (generation === this.generation) this.failed(error, "local-storage");
    }
  }

  failed(error: unknown, code: DocumentSaveErrorCode = "local-storage") {
    const failure: DocumentSaveFailure = {
      code,
      detail: error instanceof Error ? error.message : String(error),
      filePath: this.state.path,
    };
    this.showFailure(failure);
    return failure;
  }

  private showFailure(error: DocumentSaveFailure) {
    this.update({ error });
    toast.error(
      t(
        error.code === "local-cache"
          ? "editor.save.cache_failed"
          : "editor.save.failed",
      ),
      {
        description: t(`editor.save.errors.${error.code}`),
      },
    );
  }

  async save(
    archive: CapturedDocumentArchive,
    mode: DocumentSaveMode = "save",
  ): Promise<DocumentSaveResult> {
    if (this.state.saving || (this.documentId && this.documentId !== archive.document.id))
      return { status: "cancelled" };
    const { signal } = this.controller;
    const filePath = this.state.path;
    this.update({ saving: true, error: undefined });
    let result: DocumentSaveResult | undefined;
    try {
      result = await this.writeArchive(
        archive.buffer,
        archive.fileName,
        mode,
      );
      // A confirmed write still belongs to the captured file after navigation.
      if (result.status === "saved") await this.completeSave(archive, result, signal);
      else if (!signal.aborted) await this.applyResult(archive, result);
      return result;
    } catch (error) {
      const failure: DocumentSaveFailure = {
        code: result?.status === "saved" ? "local-cache" : "io",
        detail: error instanceof Error ? error.message : String(error),
        filePath: result?.status === "saved" ? result.filePath : filePath,
      };
      if (!signal.aborted) this.showFailure(failure);
      return { status: "failed", error: failure };
    } finally {
      if (!signal.aborted) this.update({ saving: false });
    }
  }

  private async applyResult(
    archive: CapturedDocumentArchive,
    result: Exclude<DocumentSaveResult, { status: "saved" }>,
  ) {
    switch (result.status) {
      case "reload":
        await this.reload(archive);
        return;
      case "failed":
        this.showFailure(result.error);
        return;
      case "cancelled":
        if (result.reason === "external-change")
          this.update({ externalChanged: true });
        if (result.reason === "source-missing") this.update({ missing: true });
    }
  }

  private async completeSave(
    archive: CapturedDocumentArchive,
    result: Extract<DocumentSaveResult, { status: "saved" }>,
    signal: AbortSignal,
  ) {
    if (!signal.aborted) {
      this.generation++;
      this.update({
        path: result.filePath,
        missing: false,
        externalChanged: false,
        savedAt: result.savedAt,
      });
    }
    if (
      archive.draft &&
      documentDrafts.get(archive.document.id) === archive.draft
    ) {
      await archive.draft.commit();
    }
    await this.files.bind(archive.document.id, result.filePath);
    await this.files.saved(
      archive.document.id,
      archive.buffer,
      result.savedAt,
    );
    if (!signal.aborted) await this.reconcile();
  }

  async reload(archive: CapturedDocumentArchive) {
    const wasInert = document.body.inert;
    document.body.inert = true;
    try {
      await this.editingChapter?.flush();
      await documentDrafts.get(archive.document.id)?.commit();
      await this.files.reloadFromSource(archive.document.id);
    } catch (error) {
      document.body.inert = wasInert;
      throw error;
    }
  }

  stop() {
    this.generation++;
    this.documentId = undefined;
    this.controller.abort();
    this.controller = new AbortController();
    this.state = initialState();
    this.listeners.forEach((listener) => listener());
  }
}
