import { Translator, type DocumentNode, type Result, type TranslationTarget } from "@hightex/htx/translator";
import { committedState, reviewing } from "@/editor/review-state";
import type { Editor, JSONContent } from "@tiptap/core";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import { textOf } from "@/utils/text-of";
import { contentAssets } from "@/utils/content-assets";
import { readDocumentRenderSnapshot } from "./storage/document-render-snapshot";
import { documentRenderModel } from "./document/render-model";
import { chapterVariables } from "./chapter/variables";
import { getEditorChapter } from "./event";
import { NodeIdentityAllocator } from "./extensions/uuid/identity";
import { Storage } from "./storage";
import type { Chapter } from "./chapter/chapter";

export type EditRange = { from: number; to: number; inline: boolean };

export function requireChapter(editor: Editor) {
  const chapter = getEditorChapter(editor);
  if (!chapter || chapter.frozen || chapter.getVersion() || (!editor.isEditable && !reviewing(editor)) ||
      editor.view.composing) throw Error(t("writing.unavailable"));
  return chapter;
}

export function selectionSource(editor: Editor) {
  const { selection, doc } = editor.state;
  if (!(selection instanceof TextSelection) || selection.empty) return;
  const { from, to, $from, $to } = selection;
  let valid = true;
  doc.nodesBetween(from, to, node => {
    if (node.isText) return;
    if (node.type.spec.code || (node.isInline && node.type.name !== "hardBreak")) valid = false;
    if (!$from.sameParent($to) && node.type.name !== "paragraph" && !node.isInline) valid = false;
  });
  if (!valid || $from.parent.type.spec.code ||
      ($from.parent.type.name === "heading" && $from.parent.attrs.level === 1)) return;
  const source = doc.textBetween(from, to, "\n", "\n");
  if (!source.trim()) return;
  const whole = $from.depth === 1 && $to.depth === 1 && $from.parentOffset === 0 &&
    $to.parentOffset === $to.parent.content.size && $from.parent.type.name === "paragraph";
  if (!$from.sameParent($to) && !whole) return;
  return { source, range: { from, to, inline: true }, whole };
}

export function unwrap<T>(result: Result<T>): T {
  if (result.value !== undefined) return result.value;
  throw Error(result.diagnostics.map(d => {
    const at = d.location ? d.location.line + ":" + d.location.column + " " : "";
    return at + d.code + " · " + d.message;
  }).join("\n"));
}

export async function writingSnapshot(editor: Editor, manual = false) {
  const chapter = requireChapter(editor);
  const documentId = chapter.getDocumentId();
  await Storage.instance.waitForDocument(documentId);
  const snapshot = await readDocumentRenderSnapshot(documentId, new AbortController().signal,
    { includeDraft: true, liveEditor: true });
  if (requireChapter(editor) !== chapter) throw Error(t("writing.conflict"));
  const stored = new Map(snapshot.chapters.map(c => [c.id, c.content]));
  snapshot.chapters = chapter.document.chapters.filter(c => !c.frozen && !c.getVersion()).map(c => ({
    id: c.getId(),
    content: c.getId() === chapter.getId() ? committedState(editor).doc.toJSON().content ?? [] : stored.get(c.getId()) ?? [],
  }));
  const assets = contentAssets(snapshot.chapters);
  if (!manual) snapshot.cites = snapshot.cites.filter(c => assets.references.has(c.key));
  snapshot.images = snapshot.images.filter(image => image.documentId === documentId || assets.images.has(image.id));
  return { snapshot, chapter, manual };
}

export type WritingSnapshot = Awaited<ReturnType<typeof writingSnapshot>>;

function targetsFor({ snapshot, chapter }: WritingSnapshot, doc: PMNode, range: EditRange) {
  const targets = new Map<string, TranslationTarget>();
  const add = (node: JSONContent) => {
    const id = node.attrs?.id;
    if (typeof id === "string" && id) {
      switch (node.type) {
        case "heading": targets.set(id, { type: "heading", level: node.attrs!.level, text: textOf(node) }); break;
        case "figureTable": targets.set(id, { type: "table" }); break;
        case "imageFigure": targets.set(id, { type: "image" }); break;
        case "blockMath": targets.set(id, { type: "equation" }); break;
        default: targets.set(id, { type: "paragraph" });
      }
    }
  };
  const visit = (node: JSONContent) => { add(node); node.content?.forEach(visit); };
  for (const item of snapshot.chapters) if (item.id !== chapter.getId()) item.content.forEach(visit);
  doc.descendants((node, pos) => {
    if (pos >= range.from && pos + node.nodeSize <= range.to) return false;
    if (node.attrs.id) add({ type: node.type.name, attrs: node.attrs,
      content: node.type.name === "heading" ? node.toJSON().content : undefined });
  });
  return targets;
}

export function prepareChange(editor: Editor, range: EditRange, nodes: readonly JSONContent[]) {
  const state = committedState(editor);
  const fragment = Fragment.fromArray(nodes.map(node => {
    const item = state.schema.nodeFromJSON(node);
    item.check();
    return item;
  }));
  if (range.inline && nodes.some(n => !state.schema.nodes[n.type!]?.isInline))
    throw Error(t("writing.invalidSelection"));
  const tr = closeHistory(state.tr).replaceWith(range.from, range.to, fragment);
  const step = tr.steps[0]?.toJSON();
  if (tr.steps.length !== 1 || step.from !== range.from || step.to !== range.to ||
      tr.doc.content.size !== state.doc.content.size + fragment.size - (range.to - range.from))
    throw Error(t("writing.invalidSelection"));
  tr.doc.check();
  return tr;
}

export async function htxContext(data: WritingSnapshot, images: Map<string, string>) {
  const { snapshot } = data;
  // Manual evaluation only needs image IDs. Avoid decoding every chapter's
  // binary resources just to convert a selected span.
  const model = await documentRenderModel(data.manual ? { ...snapshot, images: [] } : snapshot);
  return { data, images, model };
}

export function evaluateHTX(editor: Editor, context: Awaited<ReturnType<typeof htxContext>>,
    range: EditRange, markdown: string, whole = false, paragraphIds?: string[]) {
  const { data, images, model } = context;
  const { snapshot, chapter } = data;
  const doc = committedState(editor).doc;
  const targets = targetsFor(data, doc, range);
  const allocator = new NodeIdentityAllocator(targets);
  let paragraph = 0;
  const translator = new Translator({
    chapterId: chapter.query.isAttachmentChapter() ? "attachment" : chapter.getChapter(),
    variables: new Set(chapterVariables(model).keys()),
    references: new Set(snapshot.cites.map(c => c.key)), images, targets,
    allocateId: () => {
      const id = allocator.assign("paragraph", paragraphIds?.[paragraph]);
      if (paragraphIds) paragraphIds[paragraph++] = id;
      return id;
    },
  });
  let translated = range.inline ? translator.translateInline(markdown) : translator.translateFragment(markdown);
  if (whole && (markdown.includes("\n") || !translated.value)) {
    range = { from: range.from - 1, to: range.to + 1, inline: false };
    translated = translator.translateFragment(markdown);
  }
  if (doc !== committedState(editor).doc || requireChapter(editor) !== chapter) throw Error(t("writing.conflict"));
  const nodes = unwrap(translated);
  if (!nodes.length) throw Error(t("writing.invalidSelection"));
  const tr = prepareChange(editor, range, nodes);
  return { nodes, tr, model, range };
}

export async function evaluateSelection(editor: Editor) {
  if (reviewing(editor)) return;
  const selected = selectionSource(editor);
  if (!selected) return;
  const { doc, selection } = editor.state;
  try {
    const data = await writingSnapshot(editor, true);
    const images = new Map(data.snapshot.images.map(({ id }) => [id, id]));
    const { tr } = evaluateHTX(editor, await htxContext(data, images), selected.range, selected.source, selected.whole);
    if (editor.state.doc !== doc || !editor.state.selection.eq(selection)) throw Error(t("writing.conflict"));
    editor.view.dispatch(tr);
    editor.view.dispatch(closeHistory(editor.state.tr));
    editor.view.focus();
  } catch (cause) {
    toast.error(t("writing.failed"), { description: cause instanceof Error ? cause.message : String(cause) });
  }
}

export function bodyOffset(chapter: Chapter, nodes: JSONContent[]) {
  return !chapter.query.isAttachmentChapter() && nodes[0]?.type === "heading" && nodes[0].attrs?.level === 1 ? 1 : 0;
}

/** Strip only editor bookkeeping that HTX does not carry for inline atoms and containers. */
export function portableNodes(nodes: JSONContent[]): DocumentNode[] {
  return nodes.map(node => {
    const attrs = { ...node.attrs };
    // Desktop allows an unset figureId. HTX uses the stable node ID as the
    // default for @figure, including figures nested in lists and cells.
    if ((node.type === "figureTable" || node.type === "imageFigure") && attrs.figureId == null)
      attrs.figureId = attrs.id;
    if (!["paragraph", "heading", "imageFigure", "figureTable", "blockMath"].includes(node.type!))
      delete attrs.id;
    if (attrs.shouldUnique === true && !["heading", "paragraph", "imageFigure", "figureTable"].includes(node.type!))
      delete attrs.shouldUnique;
    if (node.type === "orderedList" && attrs.type == null) delete attrs.type;
    if (node.type === "refComponent" && attrs.label === false) delete attrs.label;
    if (node.type === "tableCell" || node.type === "tableHeader") {
      if (attrs.backgroundColor == null) delete attrs.backgroundColor;
    }
    return { type: node.type!, ...(node.text !== undefined && { text: node.text }),
      ...(Object.keys(attrs).length > 0 && { attrs }),
      ...(node.marks && { marks: node.marks.map(mark => {
        if (mark.type !== "link") return mark;
        const link = { ...mark.attrs };
        if (link.target === "_blank") delete link.target;
        if (link.rel === "noopener noreferrer nofollow") delete link.rel;
        if (link.class == null) delete link.class;
        return { type: "link", attrs: link };
      }) }),
      ...(node.content && { content: portableNodes(node.content) }) };
  });
}
