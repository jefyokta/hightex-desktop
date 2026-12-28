import Dexie from "dexie";
import { HighTexDB, abortPendingWrite } from "./hightex-db";
import { captureDraft, draftTables, installDraft, type PreparedDraft } from "@/utils/htx/draft-transfer";
import { getWorkspaceAuthorProfile } from "@/utils/document-profile";
import type { RecoveryDocument } from "../document/files/contracts";
import { documentFileRevision } from "../document/files/revision";
import { documentRenderModel } from "../document/render-model";
import { DocumentCategoryFormat } from "./document-category-format";
import { readDocumentSnapshot } from "./document-snapshot";
import { observe, type Observer } from "./observe";

export class RecoveryRepository {
  constructor(private readonly db = HighTexDB.getInstance()) {}

  async list(sourceDocumentId?: string): Promise<RecoveryDocument[]> {
    const documents = await this.db.documents.toArray();
    return documents
      .filter((document): document is RecoveryDocument => {
        if (!document.recovery) return false;
        return (
          !sourceDocumentId ||
          document.recovery.sourceDocumentId === sourceDocumentId
        );
      })
      .sort(
        (left, right) => right.recovery.createdAt - left.recovery.createdAt,
      );
  }

  watch(sourceId: string | undefined, observer: Observer<RecoveryDocument[]>) {
    return observe(() => this.list(sourceId), observer);
  }

  async preserve(prepared: PreparedDraft, signal?: AbortSignal) {
    const db = this.db;
    const document = prepared.state.document;
    if (!document.recovery || !document.branchName) throw Error("Missing recovery metadata");
    const { sourceDocumentId: sourceId, revision } = document.recovery;
    const name = document.branchName;
    const format = DocumentCategoryFormat.pinnedIdentity(document);
    const before = await captureDraft(db, prepared.state.document.id);
    await getWorkspaceAuthorProfile();
    // The check and installation share a write transaction across editor windows.
    // Reuse only untouched copies; an edited recovery must never replace the draft.
    return db.transaction("rw", draftTables(db), async () => {
      if (signal) abortPendingWrite(signal);
      const candidates = await this.list(sourceId);
      for (const candidate of candidates) {
        if (
          candidate.recovery.revision !== revision ||
          DocumentCategoryFormat.pinnedIdentity(candidate)?.digest !== format?.digest ||
          !candidate.recovery.preservedRevision
        )
          continue;
        if (
          (await this.currentRevision(candidate.id)) ===
          candidate.recovery.preservedRevision
        )
          return candidate;
      }
      const siblings = await db.documents
        .where("parentId")
        .equals(prepared.state.document.parentId!)
        .toArray();
      const names = new Set(
        siblings.map((document) => document.branchName?.toLocaleLowerCase()),
      );
      let branchName = name;
      for (let suffix = 2; names.has(branchName.toLocaleLowerCase()); suffix++)
        branchName = `${name} ${suffix}`;
      prepared.state.document.branchName = branchName;
      await installDraft(db, prepared, before);
      const recovery = prepared.state.document as RecoveryDocument;
      recovery.recovery.preservedRevision = await this.currentRevision(
        recovery.id,
      );
      await db.documents.put(recovery);
      return recovery;
    });
  }

  private async currentRevision(documentId: string) {
    const snapshot = await readDocumentSnapshot(documentId, {}, this.db);
    return Dexie.waitFor(
      documentRenderModel(snapshot).then(documentFileRevision),
    );
  }

  async setParentRevision(id: string, parentRevision: string) {
    await this.db.documents.update(id, { parentRevision });
  }
}
