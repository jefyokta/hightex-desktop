import type {
  DocumentSourceHost,
  ExportDocumentArchive,
  WriteDocumentArchive,
} from "@/editor/document/files/contracts";
import { useIPC } from "@/hooks/use-ipc";

export const desktopSource: DocumentSourceHost = {
  resolvePath: (id, path) => useIPC("editor").editor.sourceFile(id, path),
  async readArchive(path) {
    return new Uint8Array(await useIPC("hightex").hightex.readFile(path));
  },
  locateSource: () => useIPC("editor").editor.locateSource(),
  reloadEditor: () => useIPC("editor").editor.reloadSource(),
};

export function revealDocumentFile(path: string) {
  return useIPC("file").file.showInFolder(path);
}

export const writeDocumentArchive: WriteDocumentArchive = (buffer, name, mode) =>
  useIPC("editor").editor.save(buffer, name, mode);

export const exportDocumentArchive: ExportDocumentArchive = (buffer, name, showDialog) => {
  const preferences = useIPC("config").config.get()?.export;
  return useIPC("ipcRenderer").ipcRenderer.invoke("hightex:export", buffer, name, {
    showDialog: showDialog ?? preferences?.saveDialog ?? false,
    defaultFolder: preferences?.saveFolder,
  });
};

export function onOpenArchive(receive: (path: string) => void) {
  return useIPC("hightex").hightex.onOpenFile(receive);
}
