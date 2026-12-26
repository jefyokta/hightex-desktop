import { useEditor, type UseEditorOptions } from "@tiptap/react";
import type { Chapter } from "./chapter";

// Chapter initialization enables editing after the source has loaded. Without a
// stable dependency, useEditor copies view.isEditable (including temporary
// plugin locks) into options.editable on the next React render.
export function useChapterEditor(chapter: Chapter, options: UseEditorOptions) {
  return useEditor({ ...options, content: "", editable: false }, [chapter.getId()]);
}
