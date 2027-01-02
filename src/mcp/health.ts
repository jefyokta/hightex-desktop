import type { Editor } from "@tiptap/core";
import { writingSnapshot } from "@/editor/htx";
import { t } from "@/utils/lang";
import { sourceRevisions } from "./context";
import { editableChapters } from "./document-tools";
import { referenceLocations, scanChapters, textGroups, usages, walkBlocks, type ChapterData } from "./inspection";
import { writingWarnings } from "./warnings";
import type { Location } from "./collaboration";

export type Finding = { message: string; target?: Location };
export const groups = ["citations", "repeated", "variants", "format", "scanner"] as const;

export async function inspectHealth(chapters: ChapterData[], keys: string[], revisions: Map<string, string>, signal: AbortSignal) {
  const results: Record<typeof groups[number], Finding[]> = {
    citations: [], repeated: [], variants: [], format: [], scanner: [],
  };
  const target = (chapter: string, start: number): Location | undefined => {
    const revision = revisions.get(chapter);
    if (revision && start >= 0) return { chapter, start, end: start + 1, revision };
  };
  const nodes = walkBlocks(chapters);
  const missing = referenceLocations(nodes, keys, usages(chapters, keys), true);
  for (const { key, location } of missing)
    results.citations.push({ message: key + " · " + location.excerpt, target: target(location.chapterId, location.path[0]) });
  for (const list of textGroups(nodes, "duplicate_content").values()) {
    if (list.length < 2) continue;
    for (const row of list)
      results.repeated.push({ message: row.text.slice(0, 160), target: target(row.chapter, row.path[0]) });
  }
  for (const list of textGroups(nodes, "terminology").values()) {
    const variants = [...new Set(list.map(row => row.text))];
    if (variants.length < 2) continue;
    const seen = new Set<string>();
    for (const row of list) {
      if (seen.has(row.text)) continue;
      seen.add(row.text);
      results.variants.push({ message: row.text + " · " + variants.filter(v => v !== row.text).slice(0, 4).join(", "),
        target: target(row.chapter, row.path[0]) });
    }
  }
  for (const c of chapters) c.blocks.forEach((block, start) => {
    for (const warning of writingWarnings([block], c.abstract))
      results.format.push({ message: t(`writing.${warning}`), target: target(c.chapter, start) });
  });
  signal.throwIfAborted();
  const scan = await scanChapters(chapters, signal);
  for (const issue of scan.items) results.scanner.push({
    message: issue.message, target: issue.chapterId ? target(issue.chapterId, issue.path?.[0] ?? -1) : undefined,
  });
  return { results, failed: scan.failed };
}

export async function documentHealth(editor: Editor, signal: AbortSignal) {
  const data = await writingSnapshot(editor);
  signal.throwIfAborted();
  const revisions = await sourceRevisions(editor, data);
  return inspectHealth(editableChapters(data), data.snapshot.cites.map(c => c.key), revisions, signal);
}
