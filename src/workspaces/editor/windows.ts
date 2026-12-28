import { useIPC } from "@/hooks/use-ipc";

export const editorWindows = {
  open: (id: string, file?: string) => useIPC("editor").editor.open(id, file),
  openSection: (section: Parameters<EditorAPI["openWorkspaceSection"]>[0]) =>
    useIPC("editor").editor.openWorkspaceSection(section),
  openProfile: () => useIPC("editor").editor.openProfile(),
  isOpen: (id: string) => useIPC("editor").editor.has(id),
  flush: (id: string) => useIPC("editor").editor.flush(id),

  // Snapshot renderers and offline storage tests may have no window manager.
  get available() {
    return typeof window !== "undefined" && "editor" in useIPC("editor");
  },
  isOpenIfAvailable: (id: string) => useIPC("editor").editor?.has?.(id),
  flushIfAvailable: (id: string) => useIPC("editor").editor?.flush?.(id),
  async flushOpen(ids: readonly string[]) {
    const editor = useIPC("editor").editor;
    if (!editor) return;
    await Promise.all(ids.map(async (id) => {
      if (await editor.has(id)) await editor.flush(id);
    }));
  },
};

/** Only a live editor window participates in native close and flush requests. */
export function editorSession(): Pick<
  EditorAPI, "ready" | "onCloseState" | "onFlush" | "completeFlush"
> | undefined {
  return useIPC("editor").editor;
}
