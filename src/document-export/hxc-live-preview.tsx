import { useEffect } from "react";
import { useIPC } from "@/hooks/use-ipc";
import { describeError } from "@/exception/error-description";
import { CategoryFormat } from "@/document-engine/category";
import type { DocumentPage } from "@/types/document-engine";
import { DocumentRenderSession } from "./document-render";
import { prepareDocumentExport } from "./source/prepare-document";
import { withDocumentContexts } from "./snapshot/capture-contexts";
import { printViewportCSS } from "./print/page-viewport";
import { serializeDocumentHTML } from "./snapshot/serialize-snapshot";

export async function renderHxcPreview(
  documentId: string,
  job: HxcPreviewJob,
  watermark: boolean,
  signal: AbortSignal,
  send: (frame: HxcPreviewFrame) => Promise<void>,
) {
  const { archive, revision } = job;
  if (!archive) return;
  const start = performance.now();
  const format = await CategoryFormat.read(archive.bytes, archive.identity);
  signal.throwIfAborted();
  const input = await prepareDocumentExport(documentId, signal, { preview: format });
  const prepared = performance.now();
  const rendering = new DocumentRenderSession(input);
  const publish = async (
    pages: readonly DocumentPage[], sections: HxcPreviewFrame["sections"], partial: boolean,
  ) => {
    const laidOut = performance.now();
    await withDocumentContexts(pages, input.resources, signal, async (root, _bank, projection) => {
      const html = await serializeDocumentHTML(
        root, input.resources, input.appearance, signal, printViewportCSS(watermark),
      );
      const image = watermark ? await input.resources.data("/wm-uin.jpg") : undefined;
      signal.throwIfAborted();
      input.resources.assertCurrent();
      await send({
        revision, documentId, digest: format.identity.digest, partial, sections, html,
        projection: { views: projection.views, contexts: projection.contexts, targets: projection.targets },
        watermark: image,
        timings: {
          prepare: prepared - start,
          layoutElapsed: laidOut - prepared,
          serialize: performance.now() - laidOut,
        },
      });
    });
  };
  try {
    const { engine, titles } = await rendering.preview(signal, watermark, job.section, (section, pages) =>
      publish(pages, [{
        id: section.id, title: section.title, firstPage: 1, pages: pages.length, labels: [],
      }], true),
    );
    await publish(engine.documentPages, engine.sections.map((section) => ({
      ...section, title: titles.get(section.id) ?? "",
    })), false);
  } finally {
    rendering.destroy();
  }
}

export function HxcLivePreview({ id, token, watermark }: {
  id: string; token: string; watermark: boolean;
}) {
  useEffect(() => {
    const api = useIPC("hightex").hightex;
    let task: AbortController | undefined;
    let queue = Promise.resolve();
    const off = api.onHxcPreview(token, (job) => {
      task?.abort();
      const controller = task = new AbortController();
      // Dispose the old stylesheet and citation bindings before starting a new revision.
      queue = queue.then(async () => {
        if (!job.archive || controller.signal.aborted) return;
        try {
          await renderHxcPreview(id, job, watermark, controller.signal, (frame) =>
            api.sendHxcPreview(token, frame),
          );
        } catch (error) {
          if (!controller.signal.aborted)
            await api.sendHxcPreview(token, { revision: job.revision, error: describeError(error) });
        }
      }).catch((error) => console.error("HXC preview transport failed", error));
    });
    return () => { off(); task?.abort(); };
  }, [id, token, watermark]);
  return null;
}
