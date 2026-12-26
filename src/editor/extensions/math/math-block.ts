import { Plugin } from "@tiptap/pm/state";
import { pastedFormula } from "./clipboard";
import { editFormula } from "./request";
import { InputRule, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import katex from "katex";
import { MathBlockComponent } from "./math-block-component";
import { mathBlockFlowClass } from "./math-block-layout";

const MathBlockRegex = /^\$\$\s*([\w\S]+?)\s*\$\$\s*$/;
export const MathBlock = Node.create({
  name: "blockMath",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-latex") || "",
        renderHTML: (attributes: { latex?: string }) => ({
          latex: attributes.latex,
        }),
      },
      id: {
        default: null,
        renderHTML(attributes) {
          return { id: attributes.id };
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-latex]" }];
  },

  renderHTML({ node }) {
    return [
      "div",
      { "data-latex": node.attrs.latex, id: node.attrs.id },
      katex.renderToString(node.attrs.latex, {
        throwOnError: false,
        displayMode: true,
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockComponent, {
      className: mathBlockFlowClass,
    });
  },

  addInputRules() {
    return [
      new InputRule({
        find: MathBlockRegex,
        handler: ({ range, match, chain }) => {
          const [, latex] = match;
          chain()
            .deleteRange(range)
            .insertContentAt(range.from, {
              type: "blockMath",
              attrs: { latex: latex.trim() },
            })
            .run();
        },
      }),
    ];
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        handlePaste: (view, event) => {
          const { $from, $to } = view.state.selection;
          if (!event.clipboardData || !$from.sameParent($to) || !$from.parent.isTextblock ||
              $from.parent.type.spec.code || $from.parent.type.name === "heading") return false;
          const input = pastedFormula(event.clipboardData);
          return !!input && editFormula(this.editor, input);
        },
      },
    })];
  },
});
