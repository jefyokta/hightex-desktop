import { editFormula } from "./request";
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { mathPresentation, MathInlinePresentation } from "./presentation";

export const MathInlineComponent: React.FC<NodeViewProps> = ({ node, editor, getPos }) => {
  const open = () => {
    const pos = getPos();
    if (pos !== undefined) editFormula(editor, { mode: "inline", latex: String(node.attrs.latex ?? ""), pos });
  };
  const content = mathPresentation(String(node.attrs.latex ?? ""), false);

  return (
    <NodeViewWrapper as="span" data-math-inline role="button" tabIndex={0}
      onClick={open} onKeyDown={(event: React.KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      }}>
      <MathInlinePresentation html={content.html} />
    </NodeViewWrapper>
  );
};
