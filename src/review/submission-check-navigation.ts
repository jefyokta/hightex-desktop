import type { ScanDiagnostic } from "@hightex/scanner";
import {
  encodeScannerDiagnostic,
  scannerChapterRoute,
} from "@/scanner/navigation";
import { archiveSha256 } from "@/utils/htx/import-model";
import type { SnapshotReadModel } from "./snapshot-reader";
import { Document } from "@/editor/document";

/** Keep scanner input authored-only; account for presentation headings only when navigating. */
export function archiveScannerOffsets(
  snapshot: SnapshotReadModel,
  category: Category,
) {
  const document = Document.fromSnapshot(snapshot.document, category);
  const content = new Map(
    snapshot.chapters.map((chapter) => [chapter.id, chapter.content]),
  );
  return Object.fromEntries(
    document.chapters
      .filter((chapter) => !chapter.frozen)
      .map((chapter) => {
        const raw = [...(content.get(chapter.getChapter()) ?? [])];
        return [
          chapter.getId(),
          chapter.sourceContent(raw).length - raw.length,
        ];
      }),
  );
}

export function archiveDiagnosticForEditor(
  diagnostic: ScanDiagnostic,
  offsets: Record<string, number>,
): ScanDiagnostic {
  const offset = diagnostic.chapterId && offsets[diagnostic.chapterId];
  return offset && diagnostic.path?.length
    ? {
        ...diagnostic,
        path: [diagnostic.path[0] + offset, ...diagnostic.path.slice(1)],
      }
    : diagnostic;
}

/** Bind positions to the checked raw chapter; the editor rechecks it before selection. */
export async function checkedChapterRevisions(
  snapshot: SnapshotReadModel,
  chapterIds = snapshot.chapters.map(
    (chapter) => `${snapshot.document.id}.${chapter.id}`,
  ),
) {
  const content = new Map(
    snapshot.chapters.map((chapter) => [
      `${snapshot.document.id}.${chapter.id}`,
      chapter.content,
    ]),
  );
  return Object.fromEntries(
    await Promise.all(
      chapterIds.map(async (id) => [
        id,
        await archiveSha256(
          new TextEncoder().encode(JSON.stringify(content.get(id) ?? [])),
        ),
      ]),
    ),
  );
}

export function submissionFindingRoute(
  documentId: string,
  diagnostic: ScanDiagnostic,
  revisions: Record<string, string>,
) {
  const path = scannerChapterRoute(diagnostic.chapterId, documentId);
  const chapterRevision =
    diagnostic.chapterId && revisions[diagnostic.chapterId];
  if (!path || !chapterRevision) return;
  return `${path}?${new URLSearchParams({ diagnostic: encodeScannerDiagnostic({ ...diagnostic, ...{ chapterRevision } }), request: crypto.randomUUID() })}`;
}
