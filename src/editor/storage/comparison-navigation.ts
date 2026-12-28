import type { JSONContent } from "@tiptap/core";
import { textOf } from "@/utils/text-of";
import { chapterBlockChanges, type ChapterBlockChange } from "./comparison-blocks";
import { comparisonEntries, type ComparisonViewEntry } from "./comparison-entries";
import type { CompareStatus, DocumentComparison } from "./document-comparison";

export type ComparisonItem = ComparisonViewEntry & {
  label: string;
  group: string;
  blocks: ReturnType<typeof chapterBlockChanges>;
  normalized?: { main: JSONContent[]; branch: JSONContent[] };
};

export type ComparisonStop = {
  id: string;
  item: ComparisonItem;
  range?: ChapterBlockChange;
  status?: CompareStatus;
  search: string;
  excerpt?: string;
  sameText: boolean;
};

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** Keep normalized matching separate from the authored nodes used for display. */
export function comparisonNavigation(
  comparison: DocumentComparison,
  describe: (entry: ComparisonViewEntry, number: number) => Pick<ComparisonItem, "label" | "group">,
) {
  const entries = comparisonEntries(comparison);
  const hasChanges = entries.some((item) => item.changed);
  const stops: ComparisonStop[] = [];
  const numbers = new Map<string, number>();
  for (const view of entries) {
    if (hasChanges && !view.changed) continue;
    const { entry, section } = view;
    const number = (numbers.get(section) ?? 0) + 1;
    numbers.set(section, number);
    const chapter = section === "chapters";
    const normalized = chapter && view.changed ? {
      main: JSON.parse(entry.before ?? "[]"),
      branch: JSON.parse(entry.after ?? "[]"),
    } : undefined;
    const blocks = normalized
      ? chapterBlockChanges(normalized.main, normalized.branch)
      : { main: [], branch: [], changes: [] };
    const item = { ...view, ...describe(view, number), blocks, normalized };
    // An added or removed empty chapter is still a navigable difference.
    const ranges = blocks.changes.length ? blocks.changes : [undefined];
    ranges.forEach((range, index) => {
      const before = chapter
        ? textOf(entry.beforeNodes?.slice(range?.main.from, range?.main.to), { preserveBlockBreaks: true })
        : entry.before;
      const after = chapter
        ? textOf(entry.afterNodes?.slice(range?.branch.from, range?.branch.to), { preserveBlockBreaks: true })
        : entry.after;
      const status = !view.changed ? undefined
        : !range ? entry.status
        : range.main.from === range.main.to ? "added"
        : range.branch.from === range.branch.to ? "removed" : "modified";
      stops.push({
        id: `${item.id}:${index}`,
        item, status, range,
        excerpt: chapter && status ? (after || before)?.trim().replace(/\s+/g, " ").slice(0, 120) : undefined,
        search: normalize([item.group, item.label, before, after].join(" ")),
        sameText: chapter && status === "modified" && !!before && before === after,
      });
    });
  }
  return { stops, hasChanges };
}

export function filterComparison(stops: ComparisonStop[], query: string, filter?: CompareStatus) {
  const term = normalize(query);
  const counts = { added: 0, removed: 0, modified: 0 };
  const matches: ComparisonStop[] = [];
  const rows = new Map<ComparisonItem, ComparisonStop[]>();
  for (const stop of stops) {
    if (!stop.search.includes(term)) continue;
    if (stop.status) counts[stop.status]++;
    if (filter && filter !== stop.status) continue;
    matches.push(stop);
    const row = rows.get(stop.item);
    if (row) row.push(stop);
    else rows.set(stop.item, [stop]);
  }
  return { counts, matches, rows: [...rows] };
}
