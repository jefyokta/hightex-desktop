import { RecoveryRepository } from "../../storage/recovery-repository";
import type { Observer } from "../../storage/observe";
import { Exporter, type LocalDocumentArchive } from "@/utils/htx/exporter";
import {
  documentBranchRevision,
  prepareDocumentBranch,
} from "../../storage/document-branches";
import { documentFileRevision } from "./revision";
import { editorNotifications } from "@/editor/notifications";
import { t } from "@/utils/lang";
import type { RecoveryDocument } from "./contracts";

export class DocumentRecoveries {
  list(sourceId?: string) {
    return new RecoveryRepository().list(sourceId);
  }

  watch(sourceId: string | undefined, observer: Observer<RecoveryDocument[]>) {
    return new RecoveryRepository().watch(sourceId, observer);
  }

  async preserve(
    source: HighTexDocument,
    archive: Uint8Array | LocalDocumentArchive,
    signal?: AbortSignal,
  ): Promise<RecoveryDocument> {
    const repository = new RecoveryRepository();
    const revision = await documentFileRevision(archive instanceof Uint8Array ? archive : archive.buffer);
    const createdAt = Date.now();
    const date = new Date(createdAt);
    const pad = (value: number) => String(value).padStart(2, "0");
    const timestamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}`;
    const name = `${t("open_file.recovery_branch")} · ${timestamp}`;
    const prepared = await prepareDocumentBranch(source, name, archive);
    prepared.state.document.recovery = {
      sourceDocumentId: source.id,
      sourceTitle: source.title,
      sourceFile: source.file,
      createdAt,
      revision,
    };
    const copy = await repository.preserve(prepared, signal);
    editorNotifications.dispatch("document:updated", { document: copy });
    return copy;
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
    await new RecoveryRepository().setParentRevision(recovery.id, await documentBranchRevision(parent));
  }
}

export const documentRecoveries = new DocumentRecoveries();
