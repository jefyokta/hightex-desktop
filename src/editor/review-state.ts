import { Extension, type Editor } from "@tiptap/core";
import { Plugin, type EditorState, type Transaction } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { useSyncExternalStore } from "react";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import type { ChapterRenderContext } from "@/types/chapter-content";

export type ReviewPresentation = {
  model: DocumentRenderModel;
  context: ChapterRenderContext;
};
const active = new WeakMap<Editor, ReviewState>();
const projections = new WeakMap<PMNode, ReviewPresentation>();
export const reviewPresentation = (doc: PMNode) => projections.get(doc);
export const committedState = (editor: Editor) => active.get(editor)?.base ?? editor.state;
export const reviewing = (editor: Editor) => active.has(editor);

export function useReviewPresentation(editor: Editor) {
  const read = () => active.get(editor)?.presentation;
  return useSyncExternalStore(listener => {
    const dom = editor.view.dom;
    dom.addEventListener("review-change", listener);
    return () => dom.removeEventListener("review-change", listener);
  }, read);
}

// Keep the original plugin state (including history) intact for reject and accept.
// The live view consumes temporary states. Only layout and selection updates pass
// through while the editor is locked.
export const ReviewLock = Extension.create({
  name: "reviewLock",
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [new Plugin({
      filterTransaction(tr) {
        return !tr.docChanged || !active.has(editor) || !!active.get(editor)?.projecting;
      },
      props: { editable: () => !active.has(editor) },
    })];
  },
});

export class ReviewState {
  readonly base: EditorState;
  readonly hadFocus: boolean;
  presentation?: ReviewPresentation;
  projecting = false;
  private visible: PMNode;
  constructor(private editor: Editor) {
    if (active.has(editor)) throw Error("Review already active");
    this.base = editor.state;
    this.hadFocus = editor.view.hasFocus();
    this.visible = this.base.doc;
    active.set(editor, this);
    editor.view.dom.inert = true;
    editor.view.updateState(this.base);
  }

  get current() {
    return !this.editor.isDestroyed && active.get(this.editor) === this &&
      this.editor.state.doc === this.visible;
  }

  project(tr: Transaction) {
    this.projecting = true;
    try {
      return this.base.apply(tr.setMeta("addToHistory", false).setMeta("preventUpdate", true));
    } finally {
      this.projecting = false;
    }
  }

  show(state = this.base, presentation?: ReviewPresentation) {
    if (!this.current || (state.doc === this.visible && presentation === this.presentation)) return;
    projections.delete(this.visible);
    this.visible = state.doc;
    this.presentation = presentation;
    if (presentation) projections.set(state.doc, presentation);
    this.editor.view.updateState(state);
    this.editor.view.dom.dispatchEvent(new Event("review-change"));
  }

  close() {
    if (active.get(this.editor) !== this) return;
    const restore = this.current;
    projections.delete(this.visible);
    active.delete(this.editor);
    this.presentation = undefined;
    if (this.editor.isDestroyed) return;
    const view = this.editor.view;
    view.dom.inert = false;
    view.updateState(restore ? this.base : view.state);
    view.dom.dispatchEvent(new Event("review-change"));
  }
}
