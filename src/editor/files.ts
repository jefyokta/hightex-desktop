import { localAutosave } from "./event/local-autosave";
import { reviewing } from "@/editor/review-state";
import type { Editor } from "@tiptap/core";
import type { Chapter } from "./chapter";
import type { DocumentSourceHost, EditingChapter, WriteDocumentArchive } from "./document/files/contracts";
import { DocumentSaving } from "./document/files/saving";
import { DocumentFileSource } from "./document/files/source";
import { events, getEditorChapter, getEditorChapterBuffer, isInitialEditorSource } from "./event";
import { documentDrafts } from "./document-drafts";
import { Exporter } from "@/utils/htx/exporter";
import { t } from "@/utils/lang";

export type {
  DocumentSourceHost,
  DocumentSaveState,
  ExportDocumentArchive,
  RecoveryDocument,
  WriteDocumentArchive,
} from "./document/files/contracts";

/** Manual saves and native close requests must share the same file baseline. */
export function createEditorFiles(host: DocumentSourceHost, write: WriteDocumentArchive) {
  const documentFiles = new DocumentFileSource(host);
  return { documentFiles, documentSaving: new DocumentSaving(documentFiles, write) };
}

/** Read a committed buffer only from the editor bound to this exact chapter. */
function boundTo(editor: Editor | null, chapter: Chapter | null): editor is Editor {
  return !!editor && !!chapter && getEditorChapter(editor) === chapter &&
    (editor.isEditable || reviewing(editor));
}

export function editingChapter(editor: Editor | null, chapter: Chapter | null): EditingChapter {
  return {
    snapshot: () => boundTo(editor, chapter) ? getEditorChapterBuffer(editor) : undefined,
    isInitial: () => boundTo(editor, chapter) && isInitialEditorSource(editor),
    async flush() {
      if (chapter) await flushDocumentChanges(chapter.getDocumentId(), editor, chapter);
    },
  };
}

/** Initial tracking waits for a writable editor, or a sheet without an editor. */
export function canInitializeArchive(editor: Editor | null, chapter: Chapter) {
  return chapter.frozen || (!!editor?.isEditable && getEditorChapter(editor) === chapter);
}

export async function captureInitialArchive(
  editor: Editor | null,
  chapter: Chapter,
  current: () => boolean,
) {
  const id = chapter.getDocumentId();
  const initial = editor?.state.doc;
  await flushDocumentChanges(id, editor, chapter);
  if (!current()) return;
  const { buffer } = await new Exporter(id).buildExport();
  if (!current()) return;
  // Never mark edits made during the export as part of the clean baseline.
  return { buffer, unchanged: !editor || editor.state.doc === initial };
}

/** Both explicit Save and close-save capture the same committed content and settings draft. */
export async function flushDocumentChanges(
  documentId: string,
  editor: Editor | null,
  chapter: Chapter | null,
) {
  if (!chapter || chapter.getDocumentId() !== documentId)
    throw Error(t("editor.save.not_ready"));
  if (!chapter.frozen) {
    if (!boundTo(editor, chapter)) throw Error(t("editor.save.not_ready"));
    await events.update({ editor });
  }
  await localAutosave(chapter.document).retry();
  await chapter.document.storage.waitForDocument(documentId);
}

export async function captureDocumentArchive(
  documentId: string,
  editor: Editor | null,
  chapter: Chapter | null,
) {
  await flushDocumentChanges(documentId, editor, chapter);
  const draft = documentDrafts.get(documentId);
  const archive = await new Exporter(documentId).buildExport(
    undefined,
    draft?.document,
    draft?.original,
  );
  return {
    ...archive,
    draft,
    fileName: `${archive.document.title.replace(/[^a-zA-Z0-9-_. ]/g, "-")}.hightex`,
  };
}

export type CapturedDocumentArchive = Awaited<
  ReturnType<typeof captureDocumentArchive>
>;
