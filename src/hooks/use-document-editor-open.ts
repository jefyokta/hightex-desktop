import { useCallback, useEffect, useRef, useState } from "react";
import { useIPC } from "./use-ipc";

/** Recheck when returning from the editor. Mutations still check at execution time. */
export function useDocumentEditorOpen(documentId?: string) {
  const [openId, setOpenId] = useState<string>();
  const generation = useRef(0);
  const checkEditor = useCallback(async (id: string) => {
    const request = ++generation.current;
    const open = await useIPC("editor").editor.has(id);
    if (request === generation.current) setOpenId(open ? id : undefined);
    return open;
  }, []);

  useEffect(() => {
    if (!documentId) return;
    const refresh = () => {
      // On a background IPC failure, leave the final check to the action.
      void checkEditor(documentId).catch(() => {});
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      generation.current++;
      window.removeEventListener("focus", refresh);
    };
  }, [checkEditor, documentId]);

  return { editorOpen: Boolean(documentId && openId === documentId), checkEditor };
}
