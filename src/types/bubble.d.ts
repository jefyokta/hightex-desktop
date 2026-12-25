import { Editor } from "@tiptap/core";
import type { SelectionMathInfo } from "@/editor/utils/transform-math";

export {};
declare global {
  type BubbleMenuProps = SelectionInfo & BubbleProps & {
    onDone?: () => void;
  };
  type SelectionInfo = {
    text: string;
    from: number;
    to: number;
    isSingleWord: boolean;
    math: SelectionMathInfo | null;
  };
  type BubbleProps = {
    editor: Editor;
  };
}
