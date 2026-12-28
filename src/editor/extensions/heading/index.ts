import { textblockTypeInputRule } from "@tiptap/core";
import TipTapHeading, { type HeadingOptions } from "@tiptap/extension-heading";
import { UUIDAttributes } from "../uuid";

// Keep h4 parsing and rendering for existing documents without offering it as a heading.
export const SectionHeading = TipTapHeading.extend<HeadingOptions & { managedTitle?: boolean }>({
  addCommands() {
    const commands = this.parent!();
    if (!this.options.managedTitle) return commands;
    return {
      ...commands,
      setHeading: attrs => attrs.level === 1 ? () => false : commands.setHeading!(attrs),
      toggleHeading: attrs => attrs.level === 1 ? () => false : commands.toggleHeading!(attrs),
    };
  },
  addKeyboardShortcuts() {
    const shortcuts = { ...this.parent?.() };
    delete shortcuts["Mod-Alt-4"];
    if (this.options.managedTitle) delete shortcuts["Mod-Alt-1"];
    return shortcuts;
  },
  addInputRules() {
    return this.options.levels.filter((level) => level !== 4 && !(level === 1 && this.options.managedTitle)).map((level) =>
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
