import { Extension } from "@tiptap/core";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import { Plugin, Selection, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const isTitle = (node: Node | null) =>
  node?.type.name === "heading" && node.attrs.level === 1;

function pastedBody(fragment: Fragment): Fragment {
  const nodes: Node[] = [];
  fragment.forEach(node => {
    if (isTitle(node))
      nodes.push(node.type.create({ ...node.attrs, level: 2 }, node.content, node.marks));
    else nodes.push(node.isLeaf ? node : node.copy(pastedBody(node.content)));
  });
  return Fragment.fromArray(nodes);
}

export const ForceHeading = Extension.create({
  name: "forceHeading",
  priority: 1100,
  addKeyboardShortcuts() {
    return {
      "Mod-a": () => {
        const { doc, tr } = this.editor.state;
        const title = doc.firstChild;
        if (!title || !isTitle(title)) return false;
        const start = Selection.near(doc.resolve(title.nodeSize));
        this.editor.view.dispatch(tr.setSelection(TextSelection.between(
          start.$from, Selection.atEnd(doc).$to,
        )));
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      filterTransaction(tr, state) {
        const title = state.doc.firstChild;
        if (tr.getMeta("nodeIdentity:normalized") || !tr.docChanged || !title || !isTitle(title)) return true;
        const next = tr.doc.firstChild;
        return !!next && isTitle(next) && title.content.eq(next.content) &&
          (!title.attrs.id || title.attrs.id === next.attrs.id);
      },
      props: {
        decorations({ doc }) {
          const first = doc.firstChild;
          if (!first || !isTitle(first)) return null;
          return DecorationSet.create(doc, [
            Decoration.node(0, first.nodeSize, { contenteditable: "false", draggable: "false" }),
          ]);
        },
        transformPasted(slice) {
          return new Slice(pastedBody(slice.content), slice.openStart, slice.openEnd);
        },
      },
    })];
  },
});
