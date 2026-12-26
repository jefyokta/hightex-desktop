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
import { DraftResources } from "./resources";

type Begin = Extract<WritingCall, {name: "begin_draft"}>["args"];
export const revision = (content: JSONContent[]) => sha256Text(JSON.stringify(content));

// The active view may include a generated title or trailing paragraph. Match
// the exact save buffer when comparing it with an inactive chapter's source.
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

function body(chapter: ReturnType<typeof requireChapter>, content: JSONContent[]) {
  const offset = bodyOffset(chapter, content);
  const last = content[content.length - 1];
  // The editor adds a trailing paragraph after an attachment figure. HTX
  // attachments only contain titles and figures. Keep the cursor block in place.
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

export async function readDocumentTool(editor: Editor, call: ReadCall, resources?: DraftResources) {
  const chapter = requireChapter(editor);
  const key = chapter.getChapter();
  if (call.name === "get_document") return {
    title: chapter.document.getDocument().title, category: chapter.document.getDocument().category,
    active: key, chapters: chapter.document.chapters.filter(c => !c.frozen && !c.getVersion())
      .map(c => ({ chapter: c.getChapter(), title: c.title })),
  };
  const { snapshot } = await writingSnapshot(editor);
  const images = (resources ?? new DraftResources()).overlay({ snapshot });
  const translator = new Translator({ images });
  if (call.name === "list_references") return snapshot.cites.map(({ key, bib }) => ({ key, bib }));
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
  const owner = chapter.document.chapters.find(c => c.getChapter() === call.args.chapter);
  const entry = snapshot.chapters.find(c => c.id === owner?.getId());
  if (!entry || !owner) throw Error("Unavailable chapter");
  const { blocks } = body(owner, entry.content);
  const version = key === owner.getChapter() ? chapterRevision(editor) : revision(entry.content);
  return { chapter: owner.getChapter(), revision: await version,
    blocks: blocks.map((node, index) => ({ index, type: node.type, id: node.attrs?.id })),
    markdown: unwrap(new Translator({ chapterId: owner.query.isAttachmentChapter() ? "attachment" : owner.getChapter(),
      images }).serializeFragment(portableNodes(blocks))) };
}
