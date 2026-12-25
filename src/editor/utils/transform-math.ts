import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";

export type MathTransformMode = "inline" | "block";

export type SelectionMathInfo = {
  from: number;
  to: number;
  latex: string;
  inline: boolean;
  block: boolean;
};

export function normalizeMathSelection(text: string) {
  let value = text.trim();
  const wrappers: [string, string][] = [
    ["$$", "$$"],
    ["\\(", "\\)"],
    ["\\[", "\\]"],
    ["$", "$"],
  ];
  for (const [open, close] of wrappers) {
    const inner = value.slice(open.length, value.length - close.length);
    if (
      value.length >= open.length + close.length &&
      value.startsWith(open) &&
      value.endsWith(close) &&
      !inner.includes(close)
    ) {
      value = inner.trim();
      break;
    }
  }
  return value;
}

export function selectionMathInfo(state: EditorState): SelectionMathInfo | null {
  const { from, to, empty } = state.selection;
  if (empty || from >= to) return null;

  const $from = state.doc.resolve(from);
  const $to = state.doc.resolve(to);
  if (
    !$from.sameParent($to) ||
    !$from.parent.isTextblock ||
    $from.parent.type.spec.code
  ) {
    return null;
  }

  let hasInlineObject = false;
  state.doc.nodesBetween(from, to, (node) => {
    if (node.isText || node.isBlock) return true;
    hasInlineObject = true;
    return false;
  });
  if (hasInlineObject) return null;

  const latex = normalizeMathSelection(state.doc.textBetween(from, to, " "));
  if (!latex) return null;

  return { from, to, latex, inline: true, block: true };
}

export function transformSelectionToMath(
  editor: Editor,
  mode: MathTransformMode,
) {
  const info = selectionMathInfo(editor.state);
  if (!info) return false;

  const node =
    mode === "inline"
      ? { type: "mathInline", attrs: { latex: info.latex } }
      : { type: "blockMath", attrs: { latex: info.latex } };
  const applied = editor
    .chain()
    .insertContentAt({ from: info.from, to: info.to }, node)
    .run();
  if (applied) editor.commands.focus();
  return applied;
}
