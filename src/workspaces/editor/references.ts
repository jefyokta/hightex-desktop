import { useIPC } from "@/hooks/use-ipc";

export const editorReferences = {
  settings: () => useIPC("config").config.get()?.zotero,
  external: () => useIPC("externalReferences").externalReferences,
  openSource: (url: string) => useIPC("file").file.openExternal(url),
  zotero: (): ZoteroAPI => useIPC("zotero").zotero,
};
