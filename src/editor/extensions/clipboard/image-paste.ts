import type { Editor } from "@tiptap/core";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { getEditorChapter } from "@/editor/event";
import { Storage } from "@/editor/storage";
import { ShouldReport } from "@/exception/should-report";
import { t } from "@/utils/lang";
import { toast } from "sonner";

// Clipboard HTML carries asset keys only. Copy the pair within the workspace
// after the existing paste transforms have resolved node identities.
export function imagePaste(editor: Editor) {
  return new Plugin({
    props: {
      handlePaste(view, _event, slice) {
        const chapter = getEditorChapter(editor);
        if (!chapter || !view.editable) return false;
        const ids = new Set<string>();
        slice.content.descendants(node => {
          if (node.type.name === "image" && typeof node.attrs.src === "string" &&
              !node.attrs.src.startsWith("data:")) ids.add(node.attrs.src);
        });
        if (!ids.size) return false;
        const { doc, selection } = view.state;
        const assets = Storage.instance.assets;
        const copies = new Map<string, string>();
        void Promise.all([...ids].map(async id => {
          copies.set(id, await assets.copyImage(id, chapter.document.id));
        })).then(() => {
          if (view.isDestroyed || !view.editable || getEditorChapter(editor) !== chapter ||
              view.state.doc !== doc || !view.state.selection.eq(selection)) {
            toast.error(t("diagram.conflict"));
            return;
          }
          const rewrite = (fragment: Fragment): Fragment => {
            const children: Node[] = [];
            fragment.forEach(node => {
              const src = node.type.name === "image" && copies.get(node.attrs.src);
              if (src) children.push(node.type.create({ ...node.attrs, src }, node.content, node.marks));
              else children.push(node.isLeaf ? node : node.copy(rewrite(node.content)));
            });
            return Fragment.fromArray(children);
          };
          const pasted = new Slice(rewrite(slice.content), slice.openStart, slice.openEnd);
          view.dispatch(view.state.tr.replaceSelection(pasted).scrollIntoView()
            .setMeta("paste", true).setMeta("uiEvent", "paste"));
        }).catch(cause => { throw new ShouldReport("Copying image assets", cause); });
        return true;
      },
    },
  });
}
