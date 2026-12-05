import type {
  DocumentComparison,
  DocumentCompareEntry,
} from "./document-comparison";

export interface ComparisonViewEntry {
  id: string;
  section: string;
  entry: DocumentCompareEntry;
  changed: boolean;
}

/** Presentation order is independent of where the two immutable models came from. */
export function comparisonEntries(
  comparison: DocumentComparison,
  details: boolean,
): ComparisonViewEntry[] {
  const chapterChanges = new Map(
    comparison.sections
      .find((section) => section.key === "chapters")
      ?.entries.map((entry) => [entry.key, entry]) ?? [],
  );
  const before = new Map(
    comparison.sources.main.chapters.map((chapter) => [
      chapter.id,
      chapter.content,
    ]),
  );
  const after = new Map(
    comparison.sources.branch.chapters.map((chapter) => [
      chapter.id,
      chapter.content,
    ]),
  );
  const chapters = [...new Set([...before.keys(), ...after.keys()])].sort(
    (a, b) => a.localeCompare(b, "id", { numeric: true }),
  );
  const entries: ComparisonViewEntry[] = chapters.map((key) => ({
    id: `chapters:${key}`,
    section: "chapters",
    changed: chapterChanges.has(key),
    entry: chapterChanges.get(key) ?? {
      key,
      status: "modified",
      beforeNodes: before.get(key),
      afterNodes: after.get(key),
    },
  }));
  if (details)
    comparison.sections
      .filter((section) => section.key !== "chapters")
      .forEach((section) => {
        section.entries.forEach((entry) =>
          entries.push({
            id: `${section.key}:${entry.key}`,
            section: section.key,
            entry,
            changed: true,
          }),
        );
      });
  return entries;
}
