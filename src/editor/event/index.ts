import { committedState, reviewing } from "@/editor/review-state";
import type { Editor, JSONContent } from "@tiptap/core";
import type { Node as ModelNode } from "@tiptap/pm/model";
import { ensureUniqueId } from "../extensions/uuid/normalize-editor";
import { EditorState, Selection } from "@tiptap/pm/state";
import type { Chapter } from "../chapter/chapter";
import { ContentFixer } from "@/utils/content-fixer";
import { migrateGridToTable } from "@/utils/migrate-grid-to-table";
import { chapterTrailingContent } from "../chapter/trailing-content";

import { localAutosave } from "./local-autosave";

interface ChapterBinding {
  chapter: Chapter;
  ready: boolean;
  original: JSONContent[];
  initial?: ModelNode;
  restored?: { doc: ModelNode; original: JSONContent[] };
  lastSource?: ModelNode;
}
const editorSessions = new WeakMap<Editor, ChapterBinding>();
const normalizing = new WeakSet<Editor>();

export function getEditorChapter(editor: Editor): Chapter | undefined {
  const session = editorSessions.get(editor);
  return !editor.isDestroyed && session?.ready ? session.chapter : undefined;
}

export function isInitialEditorSource(editor: Editor): boolean {
  const session = editorSessions.get(editor);
  return (
    !editor.isDestroyed &&
    Boolean(session?.ready && committedState(editor).doc.eq(session.initial!))
  );
}

/** After reopening a chapter, an earlier undo point may also have a generated
 * title or trailing block that was never present in its stored source. */
export function rememberRestoredSource(editor: Editor, doc: ModelNode, original: JSONContent[]) {
  const session = editorSessions.get(editor);
  if (session?.ready && !doc.eq(session.initial!)) session.restored = { doc, original };
}

function storedSource(session: ChapterBinding, doc: ModelNode) {
  if (doc.eq(session.initial!)) return session.original;
  if (session.restored?.doc.eq(doc)) return session.restored.original;
}

// Keep an authored title in the archive even when the format projects a different title.
function authoredContent(session: ChapterBinding, doc: ModelNode): JSONContent[] {
  const nodes: JSONContent[] = doc.toJSON().content ?? [];
  const first = session.original[0];
  if (first?.type === "heading" && first.attrs?.level === 1 &&
      nodes[0]?.type === "heading" && nodes[0].attrs?.level === 1 &&
      session.chapter.query.isNormalChapter()) {
    nodes[0] = { ...nodes[0], content: first.content };
  }
  return nodes;
}

/** An untouched or fully undone editor still represents its original stored source. */
export function getEditorChapterBuffer(editor: Editor) {
  const session = editorSessions.get(editor);
  if (editor.isDestroyed || !session?.ready) return;
  return {
    id: session.chapter.getId(),
    content: storedSource(session, committedState(editor).doc) ?? authoredContent(session, committedState(editor).doc),
  };
}

/** Review writes finish before their undoable changes reach the editor. */
export function markReviewSaved(editor: Editor, doc: ModelNode, ids: Set<string>) {
  const session = editorSessions.get(editor);
  if (!session?.ready) return;
  session.lastSource = doc;
  session.chapter.document.identities?.remember(session.chapter.getId(), ids);
}

export const events = {
  create: async ({
    editor,
    chapter,
    isCurrent = () => true,
  }: {
    editor: Editor;
    chapter: Chapter;
    isCurrent?: () => boolean;
  }): Promise<boolean> => {
    if (editor.isDestroyed || !isCurrent()) return false;
    const session: ChapterBinding = { chapter, ready: false, original: [] };

    editorSessions.set(editor, session);
    const active = () =>
      !editor.isDestroyed &&
      isCurrent() &&
      editorSessions.get(editor) === session;
    editor.setEditable(false, false);

    await chapter.document.storage.waitForChapter(chapter.getId());
    if (!active()) return false;
    const stored = await chapter.document.storage.chapters.get(chapter.getId());
    if (!active()) return false;
    session.original = localAutosave(chapter.document).unsaved(chapter.getId()) ?? stored?.content ?? [];
    const content = chapter.sourceContent(session.original);
    const migrated = await migrateGridToTable(content);
    if (!active()) return false;

    const fixed = ContentFixer(migrated, editor.state.schema);
    editor.commands.setContent(
      {
        ...fixed,
        content: chapterTrailingContent(
          editor.state.schema,
          fixed.content ?? [],
        ),
      },
      { emitUpdate: false },
    );
    if ("fixTables" in editor.commands) editor.commands.fixTables();
    const identities = chapter.document?.identities;
    const ids = ensureUniqueId(editor, identities?.reserved(chapter.getId()));
    identities?.remember(chapter.getId(), ids);
    if (!active()) return false;
    editor.view.updateState(
      EditorState.create({
        doc: editor.state.doc,
        selection: chapter.query.isNormalChapter() && editor.state.doc.firstChild?.type.name === "heading"
          ? Selection.near(editor.state.doc.resolve(editor.state.doc.firstChild.nodeSize))
          : undefined,
        plugins: editor.state.plugins,
        schema: editor.state.schema,
      }),
    );
    if (!active()) return false;
    session.initial = editor.state.doc;
    session.lastSource = editor.state.doc;
    session.ready = true;
    editor.setEditable(true, false);
    return true;
  },
  update: async ({ editor }: { editor: Editor }): Promise<void> => {
    const chapter = getEditorChapter(editor);
    if (!chapter || reviewing(editor) || !editor.isEditable || normalizing.has(editor)) return;
    const session = editorSessions.get(editor)!;
    const autosave = localAutosave(chapter.document);
    if (editor.state.doc.eq(session.lastSource!)) {
      if (autosave.unsaved(chapter.getId())) await autosave.retry();
      return;
    }

    normalizing.add(editor);
    try {
      // Persist stable IDs now, so reopening does not repair the saved archive.
      const identities = chapter.document?.identities;
      const ids = ensureUniqueId(editor, identities?.reserved(chapter.getId()));
      identities?.remember(chapter.getId(), ids);
    } finally {
      normalizing.delete(editor);
    }
    const source = editor.state.doc;
    // Storage owns write ordering; remember the requested source before awaiting
    // so undo cannot skip its restoration while an earlier edit is still saving.
    const original = storedSource(session, source);
    // Keep the immutable revision, but serialize only the snapshot that wins
    // the save window. A failed write retains that exact revision for retry.
    let content = original;
    const snapshot = () => content ??= authoredContent(session, source);
    const persist = async () => original
      ? chapter.restoreContent(original)
      : chapter.setContent(snapshot());
    const { storage } = chapter.document;
    const id = chapter.getId();
    session.lastSource = source;
    await autosave.write(id, {
      get content() { return snapshot(); },
      persist: () => storage.scheduleAutosave?.(id, persist) ?? persist(),
    });
  },
  destroy: ({ editor }: { editor: Editor }): void => {
    editorSessions.delete(editor);
    normalizing.delete(editor);
    if (!editor.isDestroyed) editor.setEditable(false, false);
  },
} as const;

export type Events = typeof events;
