import { HighTexDB, abortPendingWrite } from "../../storage/hightex-db";
import Dexie from "dexie";
import { Exporter } from "@/utils/htx/exporter";
import {
  captureDraft,
  draftTables,
  installDraft,
} from "@/utils/htx/draft-transfer";
import {
  documentBranchRevision,
  prepareDocumentBranch,
} from "../../storage/document-branches";
import { documentFileRevision } from "./revision";
import { Manager } from "../../manager";
import { t } from "@/utils/lang";
import type { RecoveryDocument } from "./contracts";
import { readDocumentSnapshot } from "../../storage/document-snapshot";
import { documentRenderModel } from "../render-model";
import { getWorkspaceAuthorProfile } from "@/utils/document-profile";
import { DocumentCategoryFormat } from "../../storage/document-category-format";

export class DocumentRecoveries {
  async list(sourceDocumentId?: string): Promise<RecoveryDocument[]> {
    const documents = await HighTexDB.getInstance().documents.toArray();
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

  async preserve(
    source: HighTexDocument,
    bytes: Uint8Array,
    signal?: AbortSignal,
  ): Promise<RecoveryDocument> {
    const db = HighTexDB.getInstance();
    const revision = await documentFileRevision(bytes);
    const createdAt = Date.now();
    const date = new Date(createdAt);
    const pad = (value: number) => String(value).padStart(2, "0");
    const timestamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}`;
    const name = `${t("open_file.recovery_branch")} · ${timestamp}`;
    const prepared = await prepareDocumentBranch(source, name, bytes);
    const format = DocumentCategoryFormat.pinnedIdentity(prepared.state.document);
    prepared.state.document.recovery = {
      sourceDocumentId: source.id,
      sourceTitle: source.title,
      sourceFile: source.file,
      createdAt,
      revision,
    };
    const before = await captureDraft(db, prepared.state.document.id);
    await getWorkspaceAuthorProfile();
    // The check and installation share a write transaction across editor windows.
    // Reuse only untouched copies; an edited recovery must never replace the draft.
    const copy = await db.transaction("rw", draftTables(db), async () => {
      if (signal) abortPendingWrite(signal);
      const candidates = await this.list(source.id);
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
    Manager.app.dispatch("document:updated", { document: copy });
    return copy;
  }

  private async currentRevision(documentId: string) {
    const snapshot = await readDocumentSnapshot(documentId);
    return Dexie.waitFor(
      documentRenderModel(snapshot).then(documentFileRevision),
    );
  }

  /** Bind a new recovery to the file version actually installed, after ID remapping. */
  async acceptSource(
    recovery: RecoveryDocument,
    sourceId: string,
    bytes: Uint8Array,
  ) {
    if (recovery.parentRevision) return;
    const parent =
      recovery.parentId === sourceId
        ? bytes
        : (await new Exporter(recovery.parentId!).buildExport()).buffer;
    await HighTexDB.getInstance().documents.update(recovery.id, {
      parentRevision: await documentBranchRevision(parent),
    });
  }
}

export const documentRecoveries = new DocumentRecoveries();
