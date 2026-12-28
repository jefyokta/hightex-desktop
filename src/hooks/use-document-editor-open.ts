import { useCallback, useEffect, useRef, useState } from "react";
import { editorWindows } from "@/workspaces/editor/windows";

/** The focus check can go stale. Mutations must check again before writing. */
export function useDocumentEditorOpen(documentId?: string) {
  const [openId, setOpenId] = useState<string>();
  const generation = useRef(0);
  const checkEditor = useCallback(async (id: string) => {
    const request = ++generation.current;
    const open = await editorWindows.isOpen(id);
    if (request === generation.current) setOpenId(open ? id : undefined);
    return open;
  }, []);

  useEffect(() => {
    if (!documentId) return;
    const refresh = () => {
      // A failed background check leaves the last known state visible.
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
