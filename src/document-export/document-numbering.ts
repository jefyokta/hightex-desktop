import type { Editor } from "@tiptap/core";
import { prepareEditorExport } from "./source/prepare-editor";
import { DocumentRenderSession } from "./document-render";

/** Use the frozen document and canonical numbering rules without printing a PDF. */
export async function editorDocumentNumbers(
  editor: Editor,
  signal: AbortSignal,
) {
  const input = await prepareEditorExport(editor, signal);
  const rendering = new DocumentRenderSession(input);
  try {
    const labels = await rendering.chapterLabels(signal, input.active.id);
    // A category change can exclude the chapter still being edited. Keep its
    // source/history available without assigning it a page in the exported document.
    if (!labels) return { labels: [], excluded: true };
    return { labels };
  } finally {
    rendering.destroy();
  }
}
