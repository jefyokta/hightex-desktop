import { HighTexDB } from "../../storage/hightex-db";
import Dexie from "dexie";
import { Exporter } from "@/utils/htx/exporter";
import { captureDraft, draftTables, installDraft } from "@/utils/htx/draft-transfer";
import { documentBranchRevision, prepareDocumentBranch } from "../../storage/document-branches";
import { documentFileRevision } from "./revision";
import { Manager } from "../../manager";
import { t } from "@/utils/lang";
import type { RecoveryDocument } from "./contracts";
import { readDocumentSnapshot } from "../../storage/document-snapshot";
import { documentRenderModel } from "../render-model";
import { getWorkspaceAuthorProfile } from "@/utils/document-profile";

export class DocumentRecoveries {
  async list(sourceDocumentId?: string): Promise<RecoveryDocument[]> {
    const documents = await HighTexDB.getInstance().documents.toArray();
    return documents
      .filter((document): document is RecoveryDocument => {
        if (!document.recovery) return false;
        return !sourceDocumentId || document.recovery.sourceDocumentId === sourceDocumentId;
      })
      .sort((left, right) => right.recovery.createdAt - left.recovery.createdAt);
  }

  async preserve(source: HighTexDocument, bytes: Uint8Array): Promise<RecoveryDocument> {
    const db = HighTexDB.getInstance();
    const revision = await documentFileRevision(bytes);
    const name = t("open_file.recovery_branch");
    const prepared = await prepareDocumentBranch(source, name, bytes);
    prepared.state.document.recovery = {
      sourceDocumentId: source.id, sourceTitle: source.title,
      sourceFile: source.file, createdAt: Date.now(), revision,
    };
    const before = await captureDraft(db, prepared.state.document.id);
    await getWorkspaceAuthorProfile();
    // The check and installation share a write transaction across editor windows.
    // Reuse only untouched copies; an edited recovery must never replace the draft.
    const copy = await db.transaction("rw", draftTables(db), async () => {
      const candidates = await this.list(source.id);
      for (const candidate of candidates) {
        if (candidate.recovery.revision !== revision || !candidate.recovery.preservedRevision) continue;
        if (await this.currentRevision(candidate.id) === candidate.recovery.preservedRevision)
          return candidate;
      }
      const siblings = await db.documents.where("parentId").equals(prepared.state.document.parentId!).toArray();
      const names = new Set(siblings.map(document => document.branchName?.toLocaleLowerCase()));
      let branchName = name;
      for (let suffix = 2; names.has(branchName.toLocaleLowerCase()); suffix++) branchName = `${name} ${suffix}`;
      prepared.state.document.branchName = branchName;
      await installDraft(db, prepared, before);
      const recovery = prepared.state.document as RecoveryDocument;
      recovery.recovery.preservedRevision = await this.currentRevision(recovery.id);
      await db.documents.put(recovery);
      return recovery;
    });
    Manager.app.dispatch("document:updated", { document: copy });
    return copy;
  }

  private async currentRevision(documentId: string) {
    const snapshot = await readDocumentSnapshot(documentId);
    return Dexie.waitFor(documentRenderModel(snapshot).then(documentFileRevision));
  }

  /** Bind a new recovery to the file version actually installed, after ID remapping. */
  async acceptSource(recovery: RecoveryDocument, sourceId: string, bytes: Uint8Array) {
    if (recovery.parentRevision) return;
    const parent = recovery.parentId === sourceId
      ? bytes
      : (await new Exporter(recovery.parentId!).buildExport()).buffer;
    await HighTexDB.getInstance().documents.update(recovery.id, {
      parentRevision: await documentBranchRevision(parent),
    });
  }
}

export const documentRecoveries = new DocumentRecoveries();
