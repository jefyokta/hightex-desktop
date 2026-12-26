import type { Editor } from "@tiptap/core";
import { reviewPresentation } from "../editor/review-state";
import { prepareEditorExport } from "./source/prepare-editor";
import { DocumentRenderSession } from "./document-render";

/** Use the frozen document and canonical numbering rules without printing a PDF. */
export async function editorDocumentNumbers(
  editor: Editor,
  signal: AbortSignal,
) {
  const input = await prepareEditorExport(editor, signal);
  // Only live footer labels follow an unapproved proposal. PDF input stays committed.
  const proposal = reviewPresentation(editor.state.doc);
  if (proposal) {
    const model = proposal.model;
    input.model = {
      ...input.model, images: model.images, references: model.references,
      chapters: input.model.chapters.map(chapter => chapter.id === input.active.id
        ? model.chapters.find(c => c.id === chapter.id) ?? chapter : chapter),
    };
  }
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
