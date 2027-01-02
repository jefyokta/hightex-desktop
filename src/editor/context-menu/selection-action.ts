import type { Editor } from "@tiptap/core";

export const selectionMenuKey = "selectionBubbleMenu";
export const askSelection = new WeakMap<Editor, () => void>();
export const attachSelection = new WeakMap<Editor, () => void>();
