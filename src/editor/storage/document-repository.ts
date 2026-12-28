import type { HighTexDB } from "./hightex-db";
import { DocumentCategoryFormat } from "./document-category-format";
import { DocumentCategoryChange } from "./document-category-change";
import { observe, type Observer } from "./observe";
import { readDocumentSnapshot } from "./document-snapshot";
import { captureDraft, installDraft, type DraftState, type PreparedDraft } from "@/utils/htx/draft-transfer";

export class DocumentRepository {
  constructor(private readonly db: HighTexDB) {}

  async get(id: string): Promise<HighTexDocument | undefined> {
    return this.db.documents.get(id);
  }

  watch(id: string, observer: Observer<HighTexDocument | undefined>) {
    return observe(() => this.get(id), observer);
  }

  async setFile(id: string, file?: string) {
    return this.db.documents.update(id, { file });
  }

  /** A full save and a partial update both retain the current format pin. */
  async save(document: HighTexDocument, merge = false) {
    return this.db.transaction("rw", this.db.documents, async () => {
      const stored = await this.get(document.id);
      const categoryFormat = stored && DocumentCategoryFormat.pinnedIdentity(stored, document.category);
      return this.db.documents.put({
        ...(merge ? stored : undefined),
        ...document,
        categoryFormat,
      });
    });
  }

  saveSettings(document: HighTexDocument, original?: HighTexDocument) {
    return this.db.updateDocumentDraft(document, original, { keywords: true });
  }

  prepareFormat(id: string, sessionFormat?: CategoryPackageIdentity) {
    return DocumentCategoryFormat.prepareStored(id, this.db, sessionFormat);
  }

  prepareExport(id: string) {
    return DocumentCategoryFormat.prepareForArchiveExport(id, this.db);
  }

  snapshot(id: string, options?: Parameters<typeof readDocumentSnapshot>[1]) {
    return readDocumentSnapshot(id, options, this.db);
  }

  capture(id: string) {
    return captureDraft(this.db, id);
  }

  install(prepared: PreparedDraft, before: DraftState) {
    return installDraft(this.db, prepared, before);
  }

  changeCategory(document: HighTexDocument, selection: CategoryFormatListItem) {
    return new DocumentCategoryChange(this.db).apply(document, selection);
  }

  async deletionTargets(ids: string[]) {
    const documents = await this.db.documents.bulkGet(ids);
    return Promise.all(documents.filter(doc => doc !== undefined).map(async doc => ({
      doc,
      ids: await this.db.documentDeletionIds(doc.id),
    })));
  }

  remove(id: string, confirmedIds?: readonly string[]) {
    return this.db.deleteDocument(id, confirmedIds);
  }
}
