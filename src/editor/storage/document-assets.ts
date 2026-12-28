import { Symbols } from "@/utils/symbol";
import type { HighTexDB } from "./hightex-db";
import { observe, type Observer } from "./observe";

export class DocumentAssets {
  constructor(private readonly db: HighTexDB) {}

  async initializeVariables(document: HighTexDocument, scheme?: Category["chapters"]) {
    const db = this.db;
    await db.transaction("rw", db.documentVariables, async () => {
      await db.setVar("title", document.title || "", document.id);
      await db.setVar("altTitle", document.altTitle || "", document.id);
      if (!scheme) return;
      for (const chapter of scheme)
        await db.setVar(`chapter${chapter.chapter}`, chapter.title, document.id);
      await db.documentVariables.bulkPut(
        Symbols.map(([name, value]) => ({ name, value, documentId: "global" })),
      );
    });
  }

  getVar(name: string, documentId: string) {
    return this.db.getVar(name, documentId);
  }

  variables(documentId: string, includeGlobal = false) {
    return includeGlobal ? this.db.getVars(documentId) : this.db.getVarsOnlyOn(documentId);
  }

  setVar(name: string, value: string, documentId: string) {
    return this.db.setVar(name, value, documentId);
  }

  async deleteVar(name: string, documentId: string) {
    return this.db.deleteVar(name, documentId);
  }

  aliases(documentId: string) {
    return this.db.getAliases(documentId);
  }

  setAlias(key: string, value: string, documentId: string) {
    return this.db.setAlias(key, value, documentId);
  }

  async removeAlias(documentId: string, key: string) {
    await this.db.aliases.delete(`${documentId}.${key}`);
  }

  image(id: string) {
    return this.db.getBlob(id);
  }

  watchImage(id: string, observer: Observer<Blob | null>) {
    return observe(() => this.image(id), observer);
  }

  saveImage(blob: Blob, documentId: string) {
    return this.db.saveImage(blob, documentId);
  }

  removeImage(id: string) {
    return this.db.deleteImageById(id);
  }
}
