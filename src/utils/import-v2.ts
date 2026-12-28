import { editorWindows } from "@/workspaces/editor/windows";
import { editorCatalog } from "@/workspaces/editor/catalog";
import type { ImportedHighTex } from "@hightex/importer";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { HighTexImportError } from "@/exception/hightex-import";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { Document } from "@/editor/document";
import {
  captureDraft,
  installDraft,
  prepareDraftImport,
  type DraftState,
} from "./htx/draft-transfer";
import { archiveSha256, readImportModel } from "./htx/import-model";
import {
  getWorkspaceAuthorProfile,
  resolveAuthorProfile,
} from "./document-profile";
import { t } from "./lang";
import { preserveCloudAcademic } from "./cloud-academic";
import { CategoryPackageUnavailable } from "@/exception/category-package-error";

export type ImportMode = "overwrite" | "copy";

/** Desktop persistence adapter; archive parsing belongs to @hightex/importer. */
export class HighTexImporter {
  private constructor(
    readonly model: ImportedHighTex,
    readonly filePath: string,
    private readonly hash: string,
    private readonly before: DraftState,
  ) {}

  static async create(file: File, filePath: string) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const model = readImportModel(bytes);
    const before = await captureDraft(
      HighTexDB.getInstance(),
      model.document.id,
    );
    return new HighTexImporter(
      model,
      filePath,
      await archiveSha256(bytes),
      before,
    );
  }

  get exists() {
    return !!this.before.document;
  }
  get actualDocumentId() {
    return this.model.document.id;
  }

  /** Opening an existing document must not replace a running editor's draft. */
  async open(): Promise<void> {
    await editorWindows.open(this.actualDocumentId, this.filePath);
  }

  async import(mode: ImportMode = "overwrite"): Promise<HighTexDocument> {
    try {
      const db = HighTexDB.getInstance();
      const documentId =
        mode === "copy" ? crypto.randomUUID() : this.actualDocumentId;
      const before =
        mode === "copy" ? await captureDraft(db, documentId) : this.before;
      const categories = await editorCatalog.list();
      const prepared = await prepareDraftImport(
        this.model,
        documentId,
        categories,
        `local_${documentId}_${this.hash.slice(0, 16)}_`,
        { previousDocument: before.document },
      );
      prepared.state.document.authorProfileMode = "workspace";
      prepared.state.document.profile = resolveAuthorProfile(
        prepared.state.document,
        await getWorkspaceAuthorProfile(),
      );
      if (mode === "copy") {
        prepared.state.document.title = t("open_file.copy_title", {
          title: prepared.state.document.title,
        });
        delete prepared.state.document.file;
      } else {
        prepared.state.document.file = this.filePath;
        prepared.state.document.recovery = before.document?.recovery;
        prepared.state.document = preserveCloudAcademic(
          before.document,
          prepared.state.document,
        );
      }
      await installDraft(db, prepared, before);
      // Editor setup follows the database commit and runs outside its transaction.
      const doc = new Document(documentId);
      try {
        await doc.warm();
      } finally {
        doc.destroy();
      }
      return prepared.state.document;
    } catch (error) {
      if (error instanceof ShouldNotified || error instanceof CategoryPackageUnavailable) throw error;
      throw new HighTexImportError(
        error instanceof Error ? error.message : String(error),
      );
    }
  }
}
