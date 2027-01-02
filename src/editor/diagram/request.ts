import type { Editor, Range } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { activeDocument } from "@/editor/active-document";
import { getEditorChapter } from "@/editor/event";
import { reviewing } from "@/editor/review-state";
import { Storage } from "@/editor/storage";
import { createFigureImage } from "@/editor/utils/create-figure-image";
import { t } from "@/utils/lang";
import { ShouldReport } from "@/exception/should-report";
import { toast } from "sonner";
import { downloadSource } from "./source";

export const diagramEvent = "hightex-edit-diagram";
export const diagramViews = new WeakMap<Node, { id: string; missing: boolean }>();

export interface DiagramRequest {
  content?: string;
  save(blob: Blob, content: string): Promise<boolean>;
}

type Action = { range?: Range; pos?: never } |
  { pos: number; action?: "edit" | "export" | "detach"; range?: never };

export async function requestDiagram(editor: Editor, action: Action = {}) {
  const chapter = getEditorChapter(editor);
  const editable = () => chapter && !chapter.frozen && !chapter.getVersion() &&
    !editor.isDestroyed && editor.isEditable && !reviewing(editor) && !editor.view.composing;
  if (!chapter || !editable() || !editor.schema.nodes.imageFigure) return;
  const active = activeDocument.getState();
  const documentId = chapter.document.id;
  const { doc, selection } = editor.state;
  const { pos, range } = action;
  const node = pos === undefined ? undefined : doc.nodeAt(pos);
  if (pos !== undefined && node?.type.name !== "image") return;
  const assets = Storage.instance.assets;
  const current = () => !!editable() && getEditorChapter(editor) === chapter &&
    activeDocument.getState().chapter === active.chapter &&
    activeDocument.getState().document === active.document &&
    chapter.document.id === documentId && editor.state.doc === doc &&
    (pos === undefined || editor.state.doc.nodeAt(pos) === node);

  const apply = (src: string) => {
    if (!current()) return false;
    const tr = closeHistory(editor.state.tr);
    if (node && pos !== undefined) {
      if (node.attrs.src === src) return true;
      tr.setNodeAttribute(pos, "src", src);
    } else {
      tr.setSelection(range ? TextSelection.create(doc, range.from, range.to) : selection);
      tr.replaceSelectionWith(editor.schema.nodeFromJSON(createFigureImage(src, "Diagram")), false);
    }
    if (!tr.docChanged) return false;
    editor.view.dispatch(tr.scrollIntoView());
    if (editor.state.doc === doc) return false;
    editor.view.dispatch(closeHistory(editor.state.tr));
    return true;
  };

  let content: string | undefined;
  if (node && action.pos !== undefined) {
    try {
      const source = await assets.source(node.attrs.src);
      if (!source || !current()) return;
      content = source.content;
      if (action.action === "export") return downloadSource(content);
      if (action.action === "detach") {
        if (!apply(await assets.detachDiagram(node.attrs.src, documentId)))
          toast.error(t("diagram.conflict"));
        return;
      }
    } catch (cause) {
      throw new ShouldReport("Reading diagram asset", cause);
    }
  }
  const detail: DiagramRequest = {
    content,
    async save(blob, code) {
      if (!current()) return false;
      return apply(await assets.saveDiagram(blob, documentId, code));
    },
  };
  editor.view.dom.dispatchEvent(new CustomEvent(diagramEvent, { detail }));
}
