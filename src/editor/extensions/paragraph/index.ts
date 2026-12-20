import { Paragraph as TipTapParagraph } from "@tiptap/extension-paragraph";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { UUIDAttributes } from "../uuid";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragraphIndent: {
      toggleParagraphIndent: () => ReturnType;
    };
  }
}

export const Paragraph = TipTapParagraph.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      toggleParagraphIndent: () => ({ state, commands, tr, dispatch }) => {
        const { selection } = state;
        const { $from, $to } = selection;
        if (!(selection instanceof TextSelection) || $from.depth !== 1 || !$from.sameParent($to))
          return false;

        // Level 4 is the stored representation of an unindented body paragraph.
        const block = $from.parent;
        const indented = block.type === state.schema.nodes.paragraph;
        if (!indented && !(block.type === state.schema.nodes.heading && block.attrs.level === 4))
          return false;
        if (dispatch) closeHistory(tr);
        return indented ? commands.setHeading({ level: 4 }) : commands.setParagraph();
      },
    };
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      ...UUIDAttributes(this.name),
    };
  },
});
