import type { JSONContent } from "@tiptap/core";
import { chapterRenderContext } from "@/editor/chapter/render-context";
import { bodyOffset, evaluateHTX, prepareChange, type htxContext } from "@/editor/htx";
import { resolveDocumentProfile } from "@/utils/document-profile";
import type { Draft, Preview } from "./session";

export function projectDraft(draft: Draft, context: Awaited<ReturnType<typeof htxContext>>): Preview {
  const { editor, begin, doc } = draft;
  const { data } = context;
  let range = draft.range;
  let nodes: JSONContent[];
  let tr;
  if (begin.action === "delete" || begin.action === "move") {
    nodes = [];
    if (begin.action === "move") {
      const offset = bodyOffset(data.chapter, doc.toJSON().content ?? []);
      const destination = doc.resolve(0).posAtIndex(offset + begin.destination!);
      const moving = doc.slice(range.from, range.to).content;
      const before = destination < range.from;
      const gap = before ? doc.slice(destination, range.from) : doc.slice(range.to, destination);
      nodes = (before ? moving.append(gap.content) : gap.content.append(moving)).toJSON();
      range = { from: Math.min(destination, range.from), to: Math.max(destination, range.to), inline: false };
    }
    tr = prepareChange(editor, range, nodes);
  } else {
    ({ nodes, tr } = evaluateHTX(editor, context, range, draft.markdown, false, draft.paragraphIds));
  }
  if (tr.doc.eq(doc)) throw Error("No change");
  const state = draft.review.project(tr);
  const content = state.doc.toJSON().content ?? [];
  const model = { ...context.model, chapters: context.model.chapters.map(c =>
    c.id === begin.chapter ? { ...c, content } : c) };
  const format = data.chapter.document.categoryFormat;
  if (format?.usesCslCitations) model.cslCitations = format.documentCitations(model, {
    document: data.snapshot.document, profile: resolveDocumentProfile(data.snapshot.document), print: { inFrame: false },
  });
  return { nodes, state, range, presentation: { model, context: chapterRenderContext(model) }, end: tr.mapping.map(range.to) };
}
