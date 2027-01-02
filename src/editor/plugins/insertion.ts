import type { Editor, Range } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { getEditorChapter } from "../event";
import { reviewing } from "../review-state";

export function canInsert(editor: Editor) {
  if (editor.isDestroyed || !editor.isEditable || reviewing(editor) || editor.view.composing) return false;
  const chapter = getEditorChapter(editor);
  return !chapter?.frozen && !chapter?.getVersion();
}

export function insertionTarget(editor: Editor, range: Range) {
  const chapter = getEditorChapter(editor);
  const doc = editor.state.doc;
  return {
    editor,
    range,
    current: () => canInsert(editor) && editor.state.doc === doc && getEditorChapter(editor) === chapter,
  };
}

export type InsertionTarget = ReturnType<typeof insertionTarget>;
type Picker = "table" | "grid" | "citation";

export function requestPicker(editor: Editor, picker: Picker, range: Range) {
  editor.view.dom.dispatchEvent(new CustomEvent("hightex-insert-" + picker, {
    detail: insertionTarget(editor, range),
  }));
}

export function listenForPicker(editor: Editor, picker: Picker, open: (target: InsertionTarget) => void) {
  const dom = editor.view.dom;
  const type = "hightex-insert-" + picker;
  const handle = (event: Event) => open((event as CustomEvent<InsertionTarget>).detail);
  dom.addEventListener(type, handle);
  return () => dom.removeEventListener(type, handle);
}

/** Keep one undo step for the command, separate from typing its prefix. */
export function replaceCommand(editor: Editor, range: Range) {
  return editor.chain().focus().command(({ tr }) => {
    closeHistory(tr);
    return true;
  }).deleteRange(range);
}
