import type { PaginationDiagnostic } from "@/types/pagination/diagnostic";
import { ChapterContentError } from "@/exception/chapter-content-error";
import { DocumentEngineError } from "@/exception/document-engine-error";
import { PaginationImageError } from "@/exception/pagination-image-error";
import { PaginationLayoutError } from "@/exception/pagination-layout-error";

export function paginationDiagnostic(error: unknown): PaginationDiagnostic {
  if (error instanceof DocumentEngineError)
    return {
      ...error.diagnostic,
      contentKind: error.cause instanceof ChapterContentError
        ? error.cause.details[0]?.kind
        : undefined,
      message: error.message,
      code: error.code,
      level: error.level,
    };
  const source =
    error instanceof PaginationImageError ||
    error instanceof PaginationLayoutError
      ? error.source
      : undefined;
  return {
    message: error instanceof Error ? error.message : String(error),
    level: "fatal",
    code: error instanceof PaginationImageError ? error.code : "unexpected",
    ...(source ? { source } : {}),
  };
}

/** A pending layout has no result yet. Only a settled result can clear a warning.
 * Keep the latest locator for navigation even if the issue was already announced. */
export function updateLayoutWarnings(
  previous: Map<string, PaginationDiagnostic>,
  diagnostics: readonly PaginationDiagnostic[],
  pending: boolean,
) {
  if (pending) return { current: previous, added: undefined };
  const current = new Map<string, PaginationDiagnostic>();
  let added: { key: string; issue: PaginationDiagnostic } | undefined;
  for (const issue of diagnostics) {
    if (issue.level !== "warning") continue;
    const { source } = issue;
    // Text edits shift positions and change the revision, even for untouched nodes.
    const key = JSON.stringify([
      issue.code, issue.message, source?.chapterId ?? issue.sectionId,
      source?.nodeId, source?.figureId, source?.assetId,
    ]);
    if (!current.has(key)) current.set(key, issue);
    if (!added && !previous.has(key)) added = { key, issue };
  }
  return { current, added };
}
