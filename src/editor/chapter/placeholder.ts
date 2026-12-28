import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { t, type LocaleKey } from "@/utils/lang";

const front: Record<string, LocaleKey> = {
  "abstract-en": "writing.abstractEnglishHint",
  abstract: "writing.abstractHint",
  presentation: "writing.dedicationHint",
  foreword: "writing.forewordHint",
};

export function chapterPlaceholder(id: string, normal: boolean, attachment: boolean) {
  const key = attachment ? "writing.appendixHint" : normal ? "writing.chapterHint" :
    front[id] ?? "writing.sectionHint";
  return Extension.create({
    name: "chapterPlaceholder",
    addProseMirrorPlugins() {
      return [new Plugin({
        props: {
          decorations: ({ doc }) => {
            if (!this.editor.isEditable) return null;
            const first = doc.firstChild;
            const title = !attachment && first?.type.name === "heading" && first.attrs.level === 1;
            const body = doc.lastChild;
            if (doc.childCount !== (title ? 2 : 1) || body?.type.name !== "paragraph" || body.content.size) return null;
            return DecorationSet.create(doc, [
              Decoration.node(title ? first.nodeSize : 0, doc.content.size, { "data-placeholder": t(key) }),
            ]);
          },
        },
      })];
    },
  });
}
