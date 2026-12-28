export type DocumentSort = "updated" | "title" | "oldest";

export type DocumentListItem = Pick<HighTexDocument,
  "id" | "title" | "altTitle" | "category" | "keywords" | "file" | "updatedAt" | "parentId" | "branchName" | "recovery"
>;

/** Recently updated authored main documents; recovery copies stay in their own flow. */
export function recentDocuments<T extends DocumentListItem>(documents: T[]) {
  return filterDocuments(
    documents.filter(
      (doc) =>
        !doc.recovery &&
        doc.updatedAt &&
        Number.isFinite(new Date(doc.updatedAt).getTime()),
    ),
    "",
    "all",
    "updated",
  );
}

export function matchesVersionName(doc: DocumentListItem, query: string) {
  const search = query.trim().toLocaleLowerCase();
  return Boolean(search && doc.branchName?.toLocaleLowerCase().includes(search));
}

export function filterDocuments<T extends DocumentListItem>(
  documents: T[],
  query: string,
  category: string,
  sort: DocumentSort,
) {
  const search = query.trim().toLocaleLowerCase();
  const matchingParents = new Set<string>();
  if (search) {
    for (const doc of documents) {
      if (doc.parentId && matchesVersionName(doc, search)) matchingParents.add(doc.parentId);
    }
  }
  const time = (doc: T) => {
    const value = doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0;
    return Number.isFinite(value) ? value : 0;
  };
  return documents
    .filter((doc) => !doc.parentId)
    .filter(
      (doc) =>
        (category === "all" || String(doc.category) === category) &&
        (!search ||
          [
            doc.title,
            doc.altTitle,
            ...(doc.keywords?.indonesian ?? []),
            ...(doc.keywords?.english ?? []),
          ].some((value) => value?.toLocaleLowerCase().includes(search)) ||
          matchingParents.has(doc.id)),
    )
    .sort((a, b) => {
      const order =
        sort === "title"
          ? a.title.localeCompare(b.title, "id", {
              numeric: true,
              sensitivity: "base",
            })
          : sort === "oldest"
            ? time(a) - time(b)
            : time(b) - time(a);
      return (
        order ||
        a.title.localeCompare(b.title, "id", { numeric: true }) ||
        a.id.localeCompare(b.id)
      );
    });
}
