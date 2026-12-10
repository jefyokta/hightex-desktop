import type { Editor } from "@tiptap/core";
import { prepareEditorExport } from "./source/prepare-editor";
import { DocumentRenderSession } from "./document-render";

/** Reuse final document assembly, returning metadata without packaging or printing a PDF. */
export async function editorDocumentNumbers(
  editor: Editor,
  signal: AbortSignal,
) {
  const input = await prepareEditorExport(editor, signal);
  const rendering = new DocumentRenderSession(input);
  try {
    const engine = await rendering.render(signal);
    const sections = engine.sections;
    const sectionId = rendering.sectionId(input.active.id);
    const current = sections.find((section) => section.id === sectionId);
    // A category change can exclude the chapter still being edited. Keep its
    // source/history available without assigning it a page in the exported document.
    if (!current) return { labels: [], excluded: true };
    return { labels: [...current.labels] };
  } finally {
    rendering.destroy();
  }
}
