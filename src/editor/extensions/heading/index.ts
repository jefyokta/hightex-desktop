import { textblockTypeInputRule } from "@tiptap/core";
import TipTapHeading from "@tiptap/extension-heading";
import { UUIDAttributes } from "../uuid";

// Keep h4 parsing and rendering for existing documents without offering it as a heading.
export const SectionHeading = TipTapHeading.extend({
  addKeyboardShortcuts() {
    const shortcuts = { ...this.parent?.() };
    delete shortcuts["Mod-Alt-4"];
    return shortcuts;
  },
  addInputRules() {
    return this.options.levels.filter((level) => level !== 4).map((level) =>
      textblockTypeInputRule({
        find: new RegExp(`^(#{${level}})\\s$`),
        type: this.type,
        getAttributes: { level },
      }),
    );
  },
});

export const Heading = SectionHeading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...UUIDAttributes(this.name),
    };
  },
});
