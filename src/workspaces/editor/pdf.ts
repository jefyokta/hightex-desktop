import { useIPC } from "@/hooks/use-ipc";

export const editorPDF = {
  cancel: (id: string) => useIPC("editorPDFExperimental").editorPDFExperimental.cancel(id),
  onProgress: (id: string, receive: (progress: EditorPDFProgress) => void) =>
    useIPC("editorPDFExperimental").editorPDFExperimental.onProgress(id, receive),
  run: (action: "export" | "debug", snapshot: EditorPDFSnapshot, id: string) =>
    useIPC("editorPDFExperimental").editorPDFExperimental[action](snapshot, id),
  open: (path: string) => useIPC("file").file.openPath(path),
};
