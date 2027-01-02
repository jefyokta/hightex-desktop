import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Editor, JSONContent } from "@tiptap/core";
import type { Chapter } from "./chapter";
import { useChapterEditor } from "./chapter/use-chapter-editor";
import { EditorContextMenu } from "./context-menu";
import { events } from "./event";
import { refreshTableColumns } from "./extensions/table/presentation";
import { EditorPagination } from "./pagination";
import { EditorContentError } from "@/exception/editor-content-error";

export { EditorContent } from "@tiptap/react";
export { DiagramEditor } from "./diagram/dialog";
export { MathEditor } from "./extensions/math/math-editor";
export { TableMenu } from "./components/table-menu";

interface EditingOptions {
  aliasHint?: boolean;
  diagnostics: {
    inspect?: (x: number, y: number) => void;
    saveInvalidContent(fileName: string, content: JSONContent): Promise<void>;
  };
  onReady(editor: Editor): () => void;
}

/** Mount in a component keyed to the chapter. Only publish a fully loaded editor. */
export function useEditingChapter(chapter: Chapter, options: EditingOptions) {
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const alive = useRef(true);
  const contentError = useRef(false);
  const dispose = useRef<() => void>();
  const extensions = useMemo(
    () => [...chapter.extensions.get(options.aliasHint), EditorPagination],
    [chapter, options.aliasHint],
  );
  const editor = useChapterEditor(chapter, {
    extensions,
    enableContentCheck: true,
    async onCreate({ editor }) {
      const current = () => alive.current && !contentError.current && !editor.isDestroyed;
      try {
        if (!await events.create({ editor, chapter, isCurrent: current }) || !current()) return;
      } catch (error) {
        if (!current()) return;
        console.error("Unable to load chapter", error);
        setLoadFailed(true);
        return;
      }

      const menu = new EditorContextMenu(editor, { inspect: options.diagnostics.inspect });
      const release = options.onReady(editor);
      setReady(true);
      // StrictMode can reuse the uninitialized view. Only a loaded binding owns teardown.
      dispose.current = () => {
        menu.destroy();
        editor.destroy();
        release();
      };
    },
    onUpdate: ({ editor }) => events.update({ editor }),
    async onContentError({ editor }) {
      contentError.current = true;
      setLoadFailed(true);
      editor.setEditable(false);
      await options.diagnostics.saveInvalidContent(
        `${chapter.document.id}-${chapter.getId()}.json`,
        editor.getJSON(),
      );
      throw new EditorContentError(editor);
    },
  });

  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      dispose.current?.();
      dispose.current = undefined;
      if (editor) events.destroy({ editor });
    };
  }, [editor]);

  // Tables were populated while hidden. Resolve their widths before the first measurement.
  useLayoutEffect(() => {
    if (ready && editor && !editor.isDestroyed) refreshTableColumns(editor.view);
  }, [editor, ready]);

  useEffect(() => {
    if (ready && editor && !editor.isDestroyed)
      editor.commands.setEditorPagination(true);
  }, [editor, ready]);

  return { editor, ready, loadFailed };
}
