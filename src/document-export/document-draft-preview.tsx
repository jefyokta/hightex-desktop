import { useEffect } from "react";
import { useIPC } from "@/hooks/use-ipc";
import { CategoryFormat } from "@/document-engine/category";
import { Storage } from "@/editor/storage";
import { printChannel, reportPrintError } from "@/utils/print-request";
import { captureDocumentPDF } from "./capture";

export function DocumentDraftPreview({
  id,
  request,
  watermarked,
  categoryFormat,
}: {
  id: string;
  request: string;
  watermarked: boolean;
  categoryFormat: boolean;
}) {
  useEffect(() => {
    const task = new AbortController();
    const { signal } = task;
    void (async () => {
      let format: CategoryFormat | undefined;
      if (categoryFormat) {
        const data = await Storage.instance.getDocument(id);
        if (!data) throw Error("Document not found");
        const archive = await useIPC("hightex").hightex.previewCategoryFormat(
          request,
          data.category,
        );
        signal.throwIfAborted();
        format = await CategoryFormat.read(archive.bytes, archive.identity);
        signal.throwIfAborted();
      }
      const snapshot = await captureDocumentPDF(
        id,
        signal,
        undefined,
        { watermark: watermarked },
        format,
      );
      signal.throwIfAborted();
      const payload: DocumentDraftPrintPayload = {
        kind: categoryFormat ? "category-draft" : "document-draft",
        snapshot,
      };
      useIPC("ipcRenderer").ipcRenderer.send(printChannel("payload", id), payload);
    })().catch((error) => {
      if (!signal.aborted) reportPrintError(id, error);
    });
    return () => task.abort();
  }, [id, request, watermarked, categoryFormat]);
  return null;
}
