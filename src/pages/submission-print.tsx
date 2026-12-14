import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { useIPC } from "@/hooks/use-ipc";
import { installPDFSnapshot } from "@/document-export/print/install-snapshot";
import { installSubmissionViewport } from "@/review/submission-viewport";
import { SubmissionRender } from "@/review/submission-render";
import { paginationReport } from "@/editor/pagination/report-error";
import { CategoryDesktopUpdateRequired, CategoryPackageUnavailable } from "@/exception/category-package-error";

export function SubmissionPrint() {
  const { id } = useParams();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const request = query.get("request");
    if (!request || !id) return;
    const task = new AbortController();
    const { signal } = task;
    if (window.parent === window) {
      if (query.get("pdf") !== "1") return;
      const api = useIPC("snapshotPrint").snapshotPrint;
      // StrictMode disposes its first effect before consuming the one-shot nonce.
      queueMicrotask(async () => {
        if (signal.aborted) return;
        try {
          const input = await api.init(request);
          if (input.documentId !== id) throw Error("integrity_failed");
          const payload = await SubmissionRender.capture(input, signal);
          if (!signal.aborted) api.result(request, payload);
        } catch (error) {
          if (signal.aborted) return;
          const missing = error instanceof CategoryPackageUnavailable ||
            (error instanceof Error && error.message === "snapshot_category_missing");
          api.error(request, {
            error: missing ? "snapshot_category_missing" : "preview_failed",
            minDesktopVersion: error instanceof CategoryDesktopUpdateRequired ? error.minDesktopVersion : undefined,
            description: error instanceof CategoryPackageUnavailable && error.reason !== "download"
              ? error.description : undefined,
            diagnostic: missing ? undefined : paginationReport(error, "Submission capture")?.description,
          });
        }
      });
      return () => task.abort();
    }

    const send = (type: string, diagnostic?: string) => window.parent.postMessage(
      { type, request, diagnostic }, location.origin === "null" ? "*" : location.origin,
    );
    let dispose: (() => void) | undefined;
    const receive = async (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== location.origin ||
          event.data?.request !== request || event.data.type !== "snapshot:preview:init") return;
      window.removeEventListener("message", receive);
      try {
        const snapshot: EditorPDFSnapshot = event.data.snapshot;
        if (snapshot.documentId !== id) throw Error("integrity_failed");
        dispose = await installPDFSnapshot(root.current!, snapshot, signal, installSubmissionViewport);
        if (signal.aborted) dispose();
        else send("snapshot:preview:rendered");
      } catch (error) {
        if (signal.aborted) return;
        send("snapshot:preview:error", paginationReport(error, "Submission preview")?.description);
      }
    };
    window.addEventListener("message", receive);
    queueMicrotask(() => { if (!signal.aborted) send("snapshot:preview:ready"); });
    return () => {
      task.abort();
      window.removeEventListener("message", receive);
      dispose?.();
    };
  }, [id]);
  return <div ref={root} />;
}
