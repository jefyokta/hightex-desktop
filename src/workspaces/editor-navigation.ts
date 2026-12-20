export function editorChapterPath(
  documentId: string,
  chapter: string,
  version?: string | null,
) {
  return `/document/${encodeURIComponent(documentId)}/${encodeURIComponent(chapter)}${version ? `/${encodeURIComponent(version)}` : ""}`;
}

/** Only a relative route within this document may be delivered to its window. */
export function editorTargetRoute(documentId: string, value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 32_768 ||
    !value.startsWith("/document/")
  )
    throw Error("Invalid editor target");
  const url = new URL(value, "https://hightex.invalid");
  if (
    url.origin !== "https://hightex.invalid" ||
    !isEditorDocumentPath(url.pathname, documentId) ||
    !/^\/document\/[^/]+\/[^/]+$/.test(url.pathname) ||
    [...url.searchParams.keys()].some(
      (key) => !["diagnostic", "request", "guidance"].includes(key),
    ) ||
    (url.searchParams.has("guidance") && !/^[a-zA-Z0-9_-]{1,128}$/.test(url.searchParams.get("guidance")!)) ||
    url.hash
  )
    throw Error("Invalid editor target");
  return url.pathname + url.search;
}

/** A document window can only navigate between sections of its own document. */
export function isEditorDocumentPath(pathname: string, documentId: string) {
  const match = /^\/document\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?\/?$/.exec(
    pathname,
  );
  if (!match) return false;
  try {
    return (
      decodeURIComponent(match[1]) === documentId &&
      decodeURIComponent(match[2] ?? "") !== "print"
    );
  } catch {
    return false;
  }
}
