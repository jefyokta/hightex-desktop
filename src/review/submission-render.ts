import { useIPC } from "@/hooks/use-ipc";
import { Document } from "@/editor/document";
import { documentRenderFingerprint, documentRenderModel } from "@/editor/document/render-model";
import { documentSnapshotModel } from "@/editor/document/snapshot-model";
import { paginationGeometry } from "@/editor/pagination/options";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";
import { DocumentResources } from "@/document-engine/resources/document-resources";
import { capturePreparedDocument } from "@/document-export/capture";
import { resolveDocumentProfile } from "@/utils/document-profile";
import { readSnapshot } from "./snapshot-reader";
import { authoredChapterIds } from "@/utils/htx/content-policy";
import { createSnapshotPreviewStore } from "./snapshot-preview-store";

/** Runs once in a dedicated window. Never read a workspace draft or the reviewer's profile. */
export class SubmissionRender {
  static async capture(
    input: SnapshotPDFInput,
    signal: AbortSignal,
  ): Promise<SnapshotPDFPayload> {
    const source = await readSnapshot(input.file, input.source);
    signal.throwIfAborted();
    if (source.document.id !== input.documentId) throw Error("integrity_failed");
    const prepare = (category: string) => DocumentCategoryFormat.resolveIncoming(
      { category, categoryFormat: source.document.categoryFormat },
      () => authoredChapterIds(source.chapters),
      true,
    );
    // Web archives carry a category name. Desktop archives can resolve an HXC
    // directly by ID even when it is absent from the legacy directory.
    const incoming = source.document.category ? await prepare(source.document.category) : undefined;
    const { db, category } = await createSnapshotPreviewStore(
      source,
      incoming?.format ? [incoming.format.category] : await useIPC("hightex").hightex.categories(),
      incoming?.identity,
    );
    const restore = db.bindPreview();
    try {
      signal.throwIfAborted();
      const data = await db.documents.get(input.documentId);
      if (!data) throw Error("invalid_archive");
      const chapters = (await db.chapters.toArray()).filter(({ id }) =>
        !id.slice(data.id.length + 1).includes("."),
      );
      const selection = incoming ?? await prepare(data.category);
      data.categoryFormat = selection.identity;
      const active = await DocumentCategoryFormat.read(data, selection.format);
      const format = active?.archive.legacyLayout ? undefined : active;
      const resolved = active?.category ?? category;
      const model = await documentRenderModel({
        document: data,
        chapters,
        cites: await db.cite.toArray(),
        aliases: await db.aliases.toArray(),
        variables: await db.documentVariables.toArray(),
        images: await db.images.toArray(),
      });
      const context = Document.fromSnapshot(data, resolved, undefined, format);
      const snapshot = await capturePreparedDocument({
        data,
        model: documentSnapshotModel(context, model),
        category: resolved,
        format,
        baseGeometry: paginationGeometry(),
        resources: new DocumentResources(signal, format?.presentation?.digest),
        appearance: document.documentElement.className,
        sourceHash: await documentRenderFingerprint(model),
      }, signal);
      return {
        snapshot,
        format: active?.identity,
        documentId: data.id,
        sha256: source.sha256,
        keywords: data.keywords.indonesian,
        incomplete: Boolean(resolveDocumentProfile(data).incomplete),
      };
    } finally {
      restore();
      await db.delete();
    }
  }
}
