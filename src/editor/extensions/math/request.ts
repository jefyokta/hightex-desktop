import type { Editor } from "@tiptap/core";
import type { InsertionTarget } from "../../plugins/insertion";
import type { Formula } from "./clipboard";

export type FormulaRequest = Formula & { pos?: number; target?: InsertionTarget };
export const mathEditorEvent = "hightex-edit-formula";

export function editFormula(editor: Editor, detail: FormulaRequest) {
  if (editor.isDestroyed || !editor.schema.nodes.blockMath || !editor.isEditable || editor.view.composing) return false;
  const event = new CustomEvent(mathEditorEvent, { detail, cancelable: true });
  return !editor.view.dom.dispatchEvent(event);
}
