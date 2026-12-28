import type { Editor, JSONContent } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { Translator } from "@hightex/htx/translator";
import type { WritingCall, ReadCall } from "../../shared/writing";
import { bodyOffset, portableNodes, requireChapter, unwrap, writingSnapshot, type EditRange } from "@/editor/htx";
import { getEditorChapterBuffer } from "@/editor/event";
import { committedState } from "@/editor/review-state";
import { sha256Text } from "@/utils/sha256";
import { textOf } from "@/utils/text-of";
import { t } from "@/utils/lang";
import { chapterGuide, sectionGuide } from "./chapter-guide";
import { metadataOf, metadataRevision } from "./metadata";
import { writingWarnings } from "./warnings";
import { inspect, tableData, outline, portion, diagnostics } from "./inspection";
import { DraftResources } from "./resources";

type Begin = Extract<WritingCall, {name: "begin_draft"}>["args"];
export const revision = (content: JSONContent[]) => sha256Text(JSON.stringify(content));

// The save buffer accounts for titles and trailing paragraphs generated when a chapter opens.
export function chapterRevision(editor: Editor) {
  const buffer = getEditorChapterBuffer(editor);
  if (!buffer) throw Error(t("writing.unavailable"));
  return revision(buffer.content);
}

export function selectionRevision(doc: PMNode, range: EditRange) {
  return sha256Text(JSON.stringify([doc.toJSON(), range]));
}

export function selection(editor: Editor) {
  const { from, to, $from, $to } = committedState(editor).selection;
  if (!(committedState(editor).selection instanceof TextSelection) || !$from.sameParent($to) ||
      $from.parent.type.spec.code || ($from.parent.type.name === "heading" && $from.parent.attrs.level === 1))
    throw Error(t("writing.invalidSelection"));
  return { from, to, inline: true };
}

export function body(chapter: ReturnType<typeof requireChapter>, content: JSONContent[]) {
  const offset = bodyOffset(chapter, content);
  const last = content[content.length - 1];
  // HTX attachments contain only titles and figures. Leave the editor's final cursor paragraph intact.
  const trailing = chapter.query.isAttachmentChapter() && last?.type === "paragraph" && !last.content?.length;
  return { offset, blocks: content.slice(offset, trailing ? -1 : undefined) };
}

export function blockRange(doc: PMNode, chapter: ReturnType<typeof requireChapter>, input: Begin): EditRange {
  const { offset, blocks } = body(chapter, doc.toJSON().content ?? []);
  const count = blocks.length;
  const start = input.start ?? count;
  const end = input.end ?? start;
  if (start < 0 || end < start || end > count || (input.action === "insert") !== (start === end))
    throw Error("Invalid block range");
  if (input.action === "move" && (input.destination === undefined || input.destination > count ||
      (input.destination >= start && input.destination <= end))) throw Error("Invalid destination");
  const pos = (i: number) => doc.resolve(0).posAtIndex(i + offset);
  return { from: pos(start), to: pos(end), inline: false };
}

export function editableChapters({ chapter, snapshot }: Awaited<ReturnType<typeof writingSnapshot>>) {
  return snapshot.chapters.map(entry => {
    const owner = chapter.document.chapters.find(c => c.getId() === entry.id)!;
    return { chapter: owner.getChapter(), title: owner.title, blocks: body(owner, entry.content).blocks,
      attachment: owner.query.isAttachmentChapter(), abstract: !!chapterGuide(owner).keywordField };
  });
}

export async function readDocumentTool(editor: Editor, call: ReadCall, resources?: DraftResources, signal?: AbortSignal) {
  const chapter = requireChapter(editor);
  const key = chapter.getChapter();
  if (call.name === "get_document") {
    const document = await chapter.document.get();
    return {
      ...metadataOf(document), metadataRevision: await metadataRevision(document.id, document),
      category: document.category, active: key,
      chapters: chapter.document.chapters.filter(c => !c.frozen && !c.getVersion()).map(chapterGuide),
    };
  }
  const data = await writingSnapshot(editor);
  const { snapshot } = data;
  const images = (resources ?? new DraftResources()).overlay({ snapshot });
  const translator = new Translator({ images });
  signal?.throwIfAborted();
  if (call.name === "list_references") {
    const { query, key, offset, limit } = call.args;
    const list = snapshot.cites.filter(item => (!key || key === item.key) && (!query ||
      (item.key + " " + item.bib).toLowerCase().includes(query.toLowerCase()))).map(({ key, bib }) => ({ key, bib }));
    return offset === undefined && limit === undefined ? list : portion(list, call.args);
  }
  if (call.name === "read_image") {
    const id = images.get(call.args.name);
    const image = id && snapshot.images.find(item => item.id === id);
    if (!image) throw Error("Image unavailable in this document");
    const { blob } = image;
    const meta = { name: call.args.name, bytes: blob.size, mimeType: blob.type };
    if (call.args.metadataOnly) return meta;
    if (blob.size > 4000000 || !["image/png", "image/jpeg", "image/webp"].includes(blob.type))
      throw Error("Image too large or unsupported. Request metadataOnly.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    signal?.throwIfAborted();
    let raw = "";
    for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { ...meta, data: btoa(raw) };
  }
  if (call.name === "get_outline" || call.name === "read_table" || call.name === "inspect_document" || call.name === "get_diagnostics") {
    const chapters = editableChapters(data);
    if (call.name === "get_outline") return outline(chapters, call.args);
    if (call.name === "get_diagnostics") return diagnostics(chapters, call.args, signal);
    if (call.name === "read_table") {
      const table = tableData(chapters, call.args);
      const owner = chapter.document.chapters.find(c => c.getChapter() === table.chapter)!;
      const entry = snapshot.chapters.find(c => c.id === owner.getId())!;
      const hash = await (owner === chapter ? chapterRevision(editor) : revision(entry.content));
      if (call.args.revision && call.args.revision !== hash) throw Error(t("mcp.stale"));
      return { ...table, revision: hash };
    }
    if (call.args.report === "cursor_context") {
      const { doc, selection } = committedState(editor);
      const { offset, blocks } = body(chapter, doc.toJSON().content ?? []);
      const index = selection.$from.index(0) - offset;
      const start = Math.max(0, index - 1);
      return { chapter: key, index, start, revision: await chapterRevision(editor),
        blocks: blocks.slice(start, index + 2).map((node, i) => ({ index: start + i, text: textOf(node) })) };
    }
    return inspect(chapters, snapshot.cites.map(c => c.key), call.args);
  }
  if (call.name === "list_images") return [...images.keys()];
  if (call.name === "read_selection") {
    const range = selection(editor);
    const doc = committedState(editor).doc;
    return { chapter: key, revision: await selectionRevision(doc, range),
      markdown: unwrap(translator.serializeInline(portableNodes(doc.slice(range.from, range.to).content.toJSON() ?? []))) };
  }
  if (call.name === "search_document") {
    const query = call.args.query.toLowerCase();
    return snapshot.chapters.flatMap(c => {
      const owner = chapter.document.chapters.find(item => item.getId() === c.id)!;
      return body(owner, c.content).blocks.flatMap((node, index) => {
        const text = textOf(node);
        const pos = text.toLowerCase().indexOf(query);
        return pos < 0 ? [] : [{ chapter: owner.getChapter(), index, excerpt: text.slice(Math.max(0, pos - 60), pos + query.length + 60) }];
      });
    }).slice(0, 100);
  }
  if (call.name !== "read_chapter") throw Error("Tool requires an active editor session");
  const owner = chapter.document.chapters.find(c => c.getChapter() === call.args.chapter);
  const entry = snapshot.chapters.find(c => c.id === owner?.getId());
  if (!entry || !owner) throw Error("Unavailable chapter");
  const { blocks: all } = body(owner, entry.content);
  const sections = sectionGuide(all);
  const section = sections.find(item => item.start === call.args.section);
  if (call.args.section !== undefined && (!section || call.args.start !== undefined || call.args.end !== undefined))
    throw Error("Use the section start from get_outline or a block range");
  const start = section?.start ?? call.args.start ?? 0;
  const end = section?.end ?? call.args.end ?? all.length;
  if (start > end || end > all.length) throw Error("Invalid block range");
  const blocks = all.slice(start, end);
  const version = key === owner.getChapter() ? chapterRevision(editor) : revision(entry.content);
  const guide = chapterGuide(owner);
  const hash = await version;
  if (call.args.revision && hash !== call.args.revision) throw Error(t("writing.sourceChanged"));
  return { ...guide, revision: hash, sections: sections.filter(s => s.start >= start && s.start < end),
    warnings: writingWarnings(blocks, !!guide.keywordField).map(code => t(`writing.${code}`)),
    blocks: blocks.map((node, index) => ({ index: index + start, type: node.type, id: node.attrs?.id })),
    markdown: unwrap(new Translator({ chapterId: owner.query.isAttachmentChapter() ? "attachment" : owner.getChapter(),
      images }).serializeFragment(portableNodes(blocks))) };
}
