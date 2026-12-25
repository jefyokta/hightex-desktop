import { HighTexDB } from "../../storage/hightex-db";
import { readDocumentSnapshot } from "../../storage/document-snapshot";
import { documentDrafts } from "../../document-drafts";
import {
  documentRenderFingerprint,
  documentRenderModel,
} from "../render-model";
import { contentAssets } from "@/utils/content-assets";
import { numberedLists } from "@/utils/document-content";
import { readImportModel } from "@/utils/htx/import-model";
import { documentFileRevision } from "./revision";
import type { ChapterBuffer, FileBaseline } from "./contracts";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import { DocumentCategoryFormat } from "../../storage/document-category-format";

// Earlier files included unused library entries. They do not participate in
// local save status, but the original archive remains intact for cloud hashes.
function fileContent(archive: ReturnType<typeof readImportModel>): DocumentRenderModel {
  const used = contentAssets(archive.chapters).references;
  return {
    ...archive,
    chapters: archive.chapters.map(({ id, content }) => ({ id, content: numberedLists(content) })),
    references: Object.fromEntries(Object.entries(archive.references)
      .filter(([key]) => used.has(key))),
  };
}

/** Own the persisted revision of a file, independently of the open editor session. */
export class FileBaselines {
  private get records() {
    return HighTexDB.getInstance().table<FileBaseline>("file");
  }

  async find(filePath: string, documentId: string) {
    const record = await this.records.get(filePath);
    return record?.documentId === documentId ? record : undefined;
  }

  async record(documentId: string, bytes: Uint8Array, savedAt?: number, sourceBytes = bytes) {
    const document = await HighTexDB.getInstance().documents.get(documentId);
    if (!document?.file) return;

    const previous = await this.records.get(document.file);
    const archive = readImportModel(bytes);
    const model = fileContent(archive);
    const source = sourceBytes === bytes ? archive : readImportModel(sourceBytes);
    await this.records.put({
      filePath: document.file,
      documentId,
      draftRevision: await documentFileRevision(model),
      presentationRevision: await documentRenderFingerprint(model),
      categoryFormatDigest: DocumentCategoryFormat.archiveIdentity(source.manifest)?.digest,
      savedAt: savedAt ?? previous?.savedAt,
    });
  }

  async matches(
    documentId: string,
    baseline: FileBaseline,
    bytes?: Uint8Array,
    buffer?: ChapterBuffer,
  ): Promise<boolean> {
    let model: DocumentRenderModel;
    let categoryFormatDigest: string | undefined;
    if (bytes) {
      const archive = readImportModel(bytes);
      categoryFormatDigest = DocumentCategoryFormat.archiveIdentity(archive.manifest)?.digest;
      model = fileContent(archive);
    } else {
      const snapshot = await readDocumentSnapshot(documentId, {
        draft: documentDrafts.get(documentId)?.document,
        draftOriginal: documentDrafts.get(documentId)?.original,
      });
      // An uncommitted editor buffer must never be reported as a clean file.
      if (buffer) {
        const stored = snapshot.chapters.find(
          (chapter) => chapter.id === buffer.id,
        );
        if (JSON.stringify(stored?.content) !== JSON.stringify(buffer.content))
          return false;
      }
      const identity = DocumentCategoryFormat.pinnedIdentity(snapshot.document);
      if (identity?.archiveSchemaVersion === 3) categoryFormatDigest = identity.digest;
      model = await documentRenderModel(snapshot);
    }

    if (categoryFormatDigest !== baseline.categoryFormatDigest) return false;
    if (baseline.presentationRevision) {
      return (
        (await documentRenderFingerprint(model)) ===
        baseline.presentationRevision
      );
    }

    return (await documentFileRevision(model)) === baseline.draftRevision;
  }
}

export const fileBaselines = new FileBaselines();
