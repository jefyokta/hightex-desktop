import { committedState, reviewing } from "@/editor/review-state";
import type { Editor, JSONContent } from "@tiptap/core";
import type { Node as ModelNode } from "@tiptap/pm/model";
import { ensureUniqueId } from "../extensions/uuid/normalize-editor";
import { EditorState } from "@tiptap/pm/state";
import type { Chapter } from "../chapter/chapter";
import { Storage } from "../storage";
import { ContentFixer } from "@/utils/content-fixer";
import { migrateGridToTable } from "@/utils/migrate-grid-to-table";
import { chapterTrailingContent } from "../chapter/trailing-content";

interface EditorSession {
  chapter: Chapter;
  ready: boolean;
  original: JSONContent[];
  initial?: ModelNode;
  restored?: { doc: ModelNode; original: JSONContent[] };
  lastSource?: ModelNode;
}
const editorSessions = new WeakMap<Editor, EditorSession>();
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

function storedSource(session: EditorSession, doc: ModelNode) {
  if (doc.eq(session.initial!)) return session.original;
  if (session.restored?.doc.eq(doc)) return session.restored.original;
}

/** An untouched or fully undone editor still represents its original stored source. */
export function getEditorChapterBuffer(editor: Editor) {
  const session = editorSessions.get(editor);
  if (editor.isDestroyed || !session?.ready) return;
  return {
    id: session.chapter.getId(),
    content: storedSource(session, committedState(editor).doc) ?? committedState(editor).doc.toJSON().content ?? [],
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
    editorSessions.delete(editor);
    if (editor.isDestroyed || !isCurrent()) return false;
    const session: EditorSession = { chapter, ready: false, original: [] };

    editorSessions.set(editor, session);
    const active = () =>
      !editor.isDestroyed &&
      isCurrent() &&
      editorSessions.get(editor) === session;
    editor.setEditable(false, false);

    await Storage.instance.waitForChapter(chapter.getId());
    if (!active()) return false;
    const stored = await Storage.instance.getChapter(chapter.getId());
    if (!active()) return false;
    session.original = stored?.content ?? [];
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
    if (editor.state.doc.eq(session.lastSource!)) return;

    normalizing.add(editor);
    try {
      // Persist stable IDs now, so reopening does not repair the saved archive.
      const identities = chapter.document?.identities;
      const ids = ensureUniqueId(editor, identities?.reserved(chapter.getId()));
      identities?.remember(chapter.getId(), ids);
    } finally {
      normalizing.delete(editor);
    }
    const source = editor.state.doc,
      previous = session.lastSource;
    // Storage owns write ordering; remember the requested source before awaiting
    // so undo cannot skip its restoration while an earlier edit is still saving.
    session.lastSource = source;
    try {
      const original = storedSource(session, source);
      if (original)
        await chapter.restoreContent(original);
      else await chapter.setContent(editor.getJSON().content ?? []);
    } catch (error) {
      if (session.lastSource === source) session.lastSource = previous;
      throw error;
    }
  },
  destroy: ({ editor }: { editor: Editor }): void => {
    editorSessions.delete(editor);
    normalizing.delete(editor);
    if (!editor.isDestroyed) editor.setEditable(false, false);
  },
} as const;

export type Events = typeof events;
