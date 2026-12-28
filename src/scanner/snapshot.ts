import { Document } from "@/editor/document";
import { scannerNodes } from "./nodes";
import type { SnapshotReadModel } from "@/review/snapshot-reader";
import {
  createScanContext,
  type ScanContext,
} from "@hightex/scanner";

/** Adapt live editor content; the library derives graphs without cached DB state. */
export async function createSnapshot(doc: Document): Promise<ScanContext> {
  const chapters = await Promise.all(
    doc.chapters
      .filter((chapter) => !chapter.frozen)
      .map(async (chapter) => {
        const content = await chapter.getContent();
        return {
          id: chapter.getId(),
          title: chapter.title,
          numbering: String(chapter.getChapter()),
          attachment: chapter.query.isAttachmentChapter(),
          content: scannerNodes(content),
        };
      }),
  );
  return createScanContext({ chapters });
}

/** Adapt an already verified archive without warming editors or writing storage. */
export function createArchiveScanSnapshot(
  snapshot: SnapshotReadModel,
  category: Category,
): ScanContext {
  const document = Document.fromSnapshot(snapshot.document, category);
  const chapters = new Map(
    snapshot.chapters.map((chapter) => [chapter.id, chapter.content]),
  );
  return createScanContext({
    chapters: document.chapters
      .filter((chapter) => !chapter.frozen)
      .map((chapter) => ({
        id: chapter.getId(),
        title: chapter.title,
        numbering: chapter.getChapter(),
        attachment: chapter.query.isAttachmentChapter(),
        content: scannerNodes([...(chapters.get(chapter.getChapter()) ?? [])]),
      })),
  });
}
