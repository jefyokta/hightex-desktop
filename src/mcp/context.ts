import type { Editor } from "@tiptap/core";
import { ChapterGraph } from "@/editor/chapter/chapter-graph";
import { writingSnapshot, type WritingSnapshot } from "@/editor/htx";
import { t } from "@/utils/lang";
import { sectionGuide } from "./chapter-guide";
import { chapterRevision, editableChapters, revision } from "./document-tools";
import { tables } from "./inspection";

export type ContextLink = {
  label: string;
  detail?: string;
  tool: "read_chapter" | "read_table" | "list_references" | "list_comments";
  source?: { chapter: string; revision: string };
  args: { id?: string; chapter?: string; revision?: string; section?: number; index?: number };
};

export async function sourceRevisions(editor: Editor, { chapter, snapshot }: WritingSnapshot, only?: Set<string>) {
  const owners = new Map(chapter.document.chapters.map(c => [c.getId(), c]));
  const sources = snapshot.chapters.filter(entry => !only || only.has(owners.get(entry.id)!.getChapter()));
  const entries = await Promise.all(sources.map(async entry => {
    const owner = owners.get(entry.id)!;
    const hash = owner === chapter ? await chapterRevision(editor) : await revision(entry.content);
    return [owner.getChapter(), hash] as const;
  }));
  return new Map(entries);
}

export async function contextLinks(editor: Editor): Promise<ContextLink[]> {
  const data = await writingSnapshot(editor);
  const revisions = await sourceRevisions(editor, data);
  const links: ContextLink[] = [{ label: t("mcp.refs"), tool: "list_references", args: {} }];
  for (const entry of editableChapters(data)) {
    const { chapter, blocks } = entry;
    const args = { chapter, revision: revisions.get(chapter) };
    const label = t("mcp.chapterName", { chapter });
    links.push({ label, detail: entry.title, tool: "read_chapter", args });
    const graph = ChapterGraph.extractFromContent({
      content: blocks, chapter: { getChapter: () => chapter, getId: () => chapter,
        query: { isAttachmentChapter: () => entry.attachment } },
    });
    for (const section of sectionGuide(blocks)) {
      const number = graph.headings.find(h => h.path?.[0] === section.start)?.numbering;
      links.push({ label: section.title || label, detail: number ?? label + " · " + (section.start + 1),
        tool: "read_chapter", args: { ...args, section: section.start } });
    }
    for (const table of tables([entry])) {
      const number = graph.tables.find(n => n.id === table.id)?.numbering;
      links.push({ label: t("mcp.tableName", { number: number ?? chapter + " · #" + (table.index + 1) }),
        detail: table.caption, tool: "read_table", args: { ...args, index: table.index } });
    }
  }
  return links;
}

export function sameLink(left: ContextLink, right: ContextLink) {
  return left.tool === right.tool && JSON.stringify(left.args) === JSON.stringify(right.args);
}
