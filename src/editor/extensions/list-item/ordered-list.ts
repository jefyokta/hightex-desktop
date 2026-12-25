import { wrappingInputRule, type JSONContent } from "@tiptap/core";
import { OrderedList } from "@tiptap/extension-list";
import { Plugin } from "@tiptap/pm/state";

/** Only consume a complete plain-text list. Leave mixed prose and code to the editor. */
export function pastedBulletList(text: string): JSONContent | undefined {
  const levels: { indent: number; items: JSONContent[] }[] = [];
  for (const line of text.split(/\r\n?|\n/)) {
    if (!line.trim()) continue;
    const match = /^([ \t]*)[-+*•][ \t]+(.+)$/.exec(line);
    if (!match) return;
    const indent = match[1].replace(/\t/g, "    ").length;
    while (levels.length > 1 && levels[levels.length - 1].indent > indent)
      levels.pop();
    const parent = levels[levels.length - 1];
    if (!parent || indent > parent.indent) {
      if (levels.length >= 64) return;
      const items: JSONContent[] = [];
      if (parent) {
        const item = parent.items[parent.items.length - 1];
        item.content!.push({ type: "orderedList", content: items });
      }
      levels.push({ indent, items });
    } else if (indent !== parent.indent) return;
    levels[levels.length - 1].items.push({
      type: "listItem",
      content: [{ type: "paragraph", content: [{ type: "text", text: match[2] }] }],
    });
  }
  if (levels.length) return { type: "orderedList", content: levels[0].items };
}

export const ChapterOrderedList = OrderedList.extend({
  parseHTML() {
    return [...(this.parent?.() ?? []), { tag: "ul" }];
  },
  addInputRules() {
    return [
      ...(this.parent?.() ?? []),
      wrappingInputRule({ find: /^\s*[-+*•]\s$/, type: this.type }),
    ];
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        props: {
          handlePaste(view, event) {
            const data = event.clipboardData;
            if (!data || data.getData("text/html") || view.state.selection.$from.parent.type.spec.code)
              return false;
            const list = pastedBulletList(data.getData("text/plain"));
            if (!list) return false;
            const node = view.state.schema.nodeFromJSON(list);
            view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});
