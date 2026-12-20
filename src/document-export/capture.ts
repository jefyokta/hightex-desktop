import type { Editor } from "@tiptap/core";
import { sha256Text } from "@/utils/sha256";
import { layoutCheckpoint } from "@/document-engine/layout/checkpoint";
import type { DocumentEngine } from "@/document-engine";
import { Document } from "../editor/document";
import type { DocumentEngineOptions } from "@/types/document-engine";
import { DocumentRenderSession, type DocumentExportInput } from "./document-render";
import { prepareEditorExport } from "./source/prepare-editor";
import { prepareDocumentExport } from "./source/prepare-document";
import { captureDocumentContexts } from "./snapshot/capture-contexts";
import type { CategoryFormat } from "@/document-engine/category";

export interface DocumentPDFOptions extends DocumentEngineOptions {
  watermark?: boolean;
}

/** Product export: freeze input, invoke the document engine, then package native print data. */
export async function captureDocumentPDF(
  editor: Editor | Document | string,
  signal: AbortSignal,
  hooks?: (engine: DocumentEngine) => void,
  options: DocumentPDFOptions = {},
  preview?: CategoryFormat,
): Promise<EditorPDFSnapshot> {
  const configuration = structuredClone(options);
  const input =
    typeof editor === "string" || editor instanceof Document
      ? await prepareDocumentExport(editor, signal, { preview })
      : await prepareEditorExport(editor, signal);
  return capturePreparedDocument(input, signal, configuration, hooks);
}

export async function capturePreparedDocument(
  input: DocumentExportInput,
  signal: AbortSignal,
  configuration: DocumentPDFOptions = {},
  hooks?: (engine: DocumentEngine) => void,
): Promise<EditorPDFSnapshot> {
  const rendering = new DocumentRenderSession(input);
  const checkpoint = layoutCheckpoint(signal);
  try {
    const engine = await rendering.render(signal, configuration, hooks);
    await checkpoint();
    return await captureDocumentContexts(
      engine.documentPages,
      {
        documentId: input.data.id,
        sections: [...engine.sections],
        sourceHash: input.sourceHash,
        planHash: await sha256Text(
          JSON.stringify([
            input.sourceHash,
            input.baseGeometry,
            engine.identity,
            engine.sections,
          ]),
        ),
        title: input.data.title,
        author: input.data.profile?.name ?? "",
        ...(configuration.watermark
          ? { watermark: await input.resources.data("/wm-uin.jpg") }
          : {}),
      },
      input.resources,
      input.appearance,
      signal,
    );
  } finally {
    rendering.destroy();
  }
}
