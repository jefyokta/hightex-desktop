import { useIPC } from "@/hooks/use-ipc";
import { HighTexDB } from "../../storage/hightex-db";
import { HighTexImporter } from "@/utils/import-v2";
import { Exporter } from "@/utils/htx/exporter";
import { fileBaselines } from "./baselines";
import type {
  ChapterBuffer,
  DocumentFileStatus,
} from "./contracts";
import { Manager } from "../../manager";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import { Document } from "..";
import { ShouldNotified } from "@/exception/interfaces/should-notified";

/** One renderer owns one editing session, including chapter navigation and StrictMode. */
export class DocumentFileSource {
  private readonly sessions = new Map<string, Promise<void>>();
  private readonly awaitingNormalization = new Map<
    string,
    { source?: Uint8Array<ArrayBuffer>; imported: boolean }
  >();
  private readonly unavailable = new Set<string>();

  /** Read the source before mounting the first editor, never while editing. */
  load(documentId: string): Promise<void> {
    let pending = this.sessions.get(documentId);
    if (!pending) {
      pending = this.readSource(documentId).catch((error) => {
        this.sessions.delete(documentId);
        throw error;
      });
      this.sessions.set(documentId, pending);
    }
    return pending;
  }

  /** Return the file baseline after the first editable snapshot is available. */
  async initialized(documentId: string, bytes: Uint8Array) {
    const pending = this.awaitingNormalization.get(documentId);
    if (!pending) return;
    if (pending.imported && pending.source)
      await this.saved(documentId, bytes, undefined, pending.source);
    else this.awaitingNormalization.delete(documentId);
    return pending.source;
  }

  /** Native save guards need the exact startup file even if editor initialization edits its buffer. */
  fileBaseline(documentId: string) {
    return this.awaitingNormalization.get(documentId)?.source;
  }

  /** Track the exact content saved, even if editing continued during the write. */
  async saved(documentId: string, bytes: Uint8Array, savedAt?: number, sourceBytes?: Uint8Array) {
    await fileBaselines.record(documentId, bytes, savedAt, sourceBytes);
    this.awaitingNormalization.delete(documentId);
    this.unavailable.delete(documentId);
  }

  /** Explicitly replace the local draft from its linked file, then reload the editor. */
  async reloadFromSource(documentId: string) {
    const stored = await HighTexDB.getInstance().documents.get(documentId);
    const path = await useIPC("editor").editor.sourceFile(
      documentId,
      stored?.file,
    );
    if (!path) throw Error(t("open_file.source_unavailable"));
    const bytes = new Uint8Array(
      await useIPC("hightex").hightex.readFile(path),
    );
    const importer = await HighTexImporter.create(
      new File([bytes], "source.hightex"),
      path,
    );
    if (importer.actualDocumentId !== documentId)
      throw Error(t("open_file.source_identity_changed"));

    await importer.import();
    const normalized = await new Exporter(documentId).buildExport();
    await this.saved(documentId, normalized.buffer, undefined, bytes);
    await useIPC("editor").editor.reloadSource();
  }

  async status(
    documentId: string,
    bytes?: Uint8Array,
    buffer?: ChapterBuffer,
  ): Promise<DocumentFileStatus> {
    const document = await HighTexDB.getInstance().documents.get(documentId);
    const path = document?.file;
    const baseline = path
      ? await fileBaselines.find(path, documentId)
      : undefined;
    return {
      path,
      savedAt: baseline?.savedAt,
      missing: this.unavailable.has(documentId),
      modified:
        !baseline ||
        !(await fileBaselines.matches(documentId, baseline, bytes, buffer)),
    };
  }

  async bind(documentId: string, path: string) {
    const active = Document.instance;
    if (active?.id === documentId) await active.setFilePath(path);
    else
      await HighTexDB.getInstance().documents.update(documentId, {
        file: path,
      });
  }

  async locate(documentId: string): Promise<void> {
    try {
      const db = HighTexDB.getInstance();
      const path = await useIPC("editor").editor.locateSource();
      if (!path) return;
      await this.bind(documentId, path);
      const bytes = new Uint8Array(
        await useIPC("hightex").hightex.readFile(path),
      );
      const importer = await HighTexImporter.create(
        new File([bytes], "source.hightex"),
        path,
      );
      if (importer.actualDocumentId !== documentId)
        throw Error(t("open_file.source_identity_changed"));
      // Keep local content authoritative while comparing against the relocated file.
      await fileBaselines.record(documentId, bytes);
      this.unavailable.delete(documentId);
      const document = await db.documents.get(documentId);
      if (document) Manager.app.dispatch("document:updated", { document });
      toast.success(t("open_file.source_reconnected"), {
        description: t("open_file.source_reconnected_description"),
      });
    } catch (error) {
      this.unavailable.add(documentId);
      toast.error(t("open_file.locate_failed"), {
        description:
          error instanceof ShouldNotified
            ? error.description
            : error instanceof Error
              ? error.message
              : String(error),
      });
    }
  }

  private async readSource(documentId: string) {
    const db = HighTexDB.getInstance();
    const stored = await db.documents.get(documentId);
    const path = await useIPC("editor").editor.sourceFile(
      documentId,
      stored?.file,
    );
    if (!path) return;

    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = new Uint8Array(await useIPC("hightex").hightex.readFile(path));
    } catch (error) {
      if (!stored) throw error;
      this.unavailable.add(documentId);
      toast.warning(t("open_file.source_unavailable"), {
        description: path,
        action: {
          label: t("open_file.locate_source"),
          onClick: () => {
            void this.locate(documentId);
          },
        },
      });
      return;
    }

    if (stored) {
      // Existing IDs always open from IndexedDB. The linked archive is only the
      // comparison/save baseline; it never replaces the local draft on startup.
      try {
        const importer = await HighTexImporter.create(
          new File([bytes], "source.hightex"),
          path,
        );
        if (importer.actualDocumentId !== documentId)
          throw Error(t("open_file.source_identity_changed"));
        await this.bind(documentId, path);
        await fileBaselines.record(documentId, bytes);
        this.awaitingNormalization.set(documentId, {
          source: bytes,
          imported: false,
        });
      } catch (error) {
        this.unavailable.add(documentId);
        // A bad or temporarily unreadable archive must not pin this renderer
        // session to a resolved no-op. Let the next open attempt read it again.
        this.sessions.delete(documentId);
        toast.warning(t("open_file.source_unavailable"), {
          description:
            error instanceof Error ? error.message : String(error),
          action: {
            label: t("open_file.locate_source"),
            onClick: () => void this.locate(documentId),
          },
        });
      }
      return;
    }

    const importer = await HighTexImporter.create(
      new File([bytes], "source.hightex"),
      path,
    );
    if (importer.actualDocumentId !== documentId)
      throw Error(t("open_file.source_identity_changed"));
    const document = await importer.import();
    const normalized = await new Exporter(documentId).buildExport();
    await this.saved(documentId, normalized.buffer, undefined, bytes);
    this.awaitingNormalization.set(documentId, { source: bytes, imported: true });
    Manager.app.dispatch("document:updated", { document });
  }
}

export const documentFiles = new DocumentFileSource();
