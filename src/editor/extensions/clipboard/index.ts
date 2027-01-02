import { Extension } from "@tiptap/core";
import { imagePaste } from "./image-paste";
import { CutClipboard } from "./cut-clipboard";

export const ChapterClipboard = Extension.create({
  name: "chapterClipboard",
  priority: 1000,
  addProseMirrorPlugins() {
    return [new CutClipboard().plugin, imagePaste(this.editor)];
  },
});
