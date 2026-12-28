import type { JSONContent } from "@tiptap/core";
import { useIPC } from "@/hooks/use-ipc";
import { ExportTimeout } from "@/exception/export-time-out";
import { MainProcessError } from "@/exception/interfaces/main-process-error";
import { ShouldNotified } from "@/exception/interfaces/should-notified";

function desktopError(payload: unknown) {
  if (payload && typeof payload === "object" && "name" in payload && "error" in payload) {
    const { name, error } = payload;
    if (name === "ShouldNotified" && typeof error === "string")
      return { name, error: new ShouldNotified(error) };
    if (error && typeof error === "object") {
      if (name === "export-timeout" && "desc" in error && "logFile" in error &&
        typeof error.desc === "string" && typeof error.logFile === "string")
        return { name, error: new ExportTimeout(error.desc, error.logFile) };
      if (name === "ShouldNotified" && "message" in error && "description" in error &&
        typeof error.message === "string" && typeof error.description === "string")
        return { name, error: new ShouldNotified({ message: error.message, description: error.description }) };
    }
  }
  const error = new MainProcessError(String(payload));
  return { name: error.name, error };
}

export function onDesktopError(callback: (event: ReturnType<typeof desktopError>) => void) {
  return useIPC("application").application?.onError?.((value) => callback(desktopError(value)));
}

export const editorDiagnostics = {
  get inspect() {
    return useIPC("application").application.isDev
      ? (x: number, y: number) => useIPC("application").application.inspectElement(x, y)
      : undefined;
  },
  saveInvalidContent: (fileName: string, content: JSONContent) =>
    useIPC("hightex").hightex.saveContentError({ fileName, content }),
  version: () => useIPC("hightex").hightex.version(),
  report: (issue: { title: string; description: string }) =>
    useIPC("hightex").hightex.reportError(issue),
};
