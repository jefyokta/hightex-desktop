import type { Editor } from "@tiptap/core";
import { ChapterNotFound } from "@/exception/chapter-not-found";
import type { Chapter } from "./chapter";
import { Document } from "./document";
import { CategoryEditorNavigation } from "./document/category-navigation";
import { DocumentMetadataObserver } from "./document/metadata-observer";
import { flushDocumentChanges } from "./files";

export type { Chapter } from "./chapter";
export { chapterLabel } from "./chapter/outline";
export { paginationReport } from "./pagination/report-error";

export interface EditorSessionHost {
  prepareDraft(id: string, signal: AbortSignal): Promise<void>;
  holdFormat(format?: CategoryPackageIdentity): Promise<void> | undefined;
}

interface OpenChapter {
  chapter?: string;
  version?: string;
  allowFallback?: boolean;
}

type OpenResult = { chapter: Chapter } | { redirect: string };

/** One document route, including its chapter changes and reusable generated sheets. */
export class EditorSession {
  private owner?: Document;
  private loading?: AbortController;
  private format?: CategoryPackageIdentity;
  private observer?: DocumentMetadataObserver;

  constructor(readonly id: string, private readonly host: EditorSessionHost) {}

  private release() {
    this.loading?.abort();
    this.loading = undefined;
    this.observer?.stop();
    this.observer = undefined;
    this.owner?.destroy();
    this.owner = undefined;
  }

  close() {
    this.release();
    this.format = undefined;
    void this.host.holdFormat();
  }

  /** Replaced requests return no result and never publish a stale selection. */
  async open({ chapter = "1", version, allowFallback }: OpenChapter): Promise<OpenResult | undefined> {
    this.release();
    const request = new AbortController();
    this.loading = request;
    const { signal } = request;
    let candidate: Document | undefined;
    try {
      if (!version) await this.host.prepareDraft(this.id, signal);
      if (signal.aborted) return;
      const doc = new Document(this.id, version);
      candidate = doc;
      await doc.storage.waitForDocument(this.id);
      if (signal.aborted) return;
      await doc.warm({ activate: false, forEditing: !version, sessionFormat: this.format });
      if (signal.aborted) return;
      const format = doc.categoryFormat?.identity;
      await Promise.all([
        this.host.holdFormat(format),
        doc.aliases.load().catch((error) => {
          if (!signal.aborted) console.warn("Could not load abbreviation hints", error);
        }),
      ]);
      if (signal.aborted) return;
      this.format = format;
      const selected = CategoryEditorNavigation.chapters(doc).find(
        (item) => item.getChapter() === chapter,
      );
      if (!selected) {
        if (allowFallback) {
          const fallback = doc.chapters.find((item) => item.getChapter() === "1") ??
            doc.chapters.find((item) => !item.frozen) ?? doc.chapters[0];
          if (fallback) return { redirect: fallback.getChapter() };
        }
        throw new ChapterNotFound(chapter);
      }
      this.owner = doc;
      candidate = undefined;
      doc.activate(selected);
      if (!signal.aborted) return { chapter: selected };
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      candidate?.destroy();
      if (this.loading === request) this.loading = undefined;
    }
  }

  sheet(chapterId: string) {
    if (!this.owner?.categoryFormat) return;
    return CategoryEditorNavigation.chapters(this.owner).find(
      (chapter) => chapter.getId() === chapterId && CategoryEditorNavigation.sheetId(chapter),
    );
  }

  selectSheet(chapter: Chapter) {
    if (this.owner !== chapter.document || Document.instance !== this.owner ||
        this.sheet(chapter.getId()) !== chapter) return false;
    if (Document.current !== chapter) Document.setCurrentChapter(chapter);
    return true;
  }

  observe(changed: () => void, failed: (error: unknown) => void) {
    const owner = this.owner;
    if (!owner) return;
    this.observer?.stop();
    const observer = new DocumentMetadataObserver(owner, () => {
      const current = Document.current;
      if (current?.document !== owner) return;
      Document.setCurrentChapter(current);
      changed();
    }, failed);
    this.observer = observer;
    return () => {
      observer.stop();
      if (this.observer === observer) this.observer = undefined;
    };
  }

  refreshIdentity() {
    return this.owner?.refreshWorkspaceIdentity();
  }

  categoryChanged(format?: CategoryPackageIdentity) {
    this.release();
    this.format = format;
  }

  async applyFormat(editor: Editor | null, chapter: Chapter) {
    const owner = this.owner;
    if (owner !== chapter.document || chapter.getVersion() || editor?.view.composing) return false;
    const editable = editor?.isEditable;
    try {
      const flushed = flushDocumentChanges(this.id, editor, chapter);
      if (editable) editor.setEditable(false, false);
      await flushed;
      if (this.owner !== owner) return false;
      const applied = await owner.storage.documents.prepareFormat(this.id);
      if (this.owner !== owner) return false;
      this.categoryChanged(applied);
      return true;
    } catch (error) {
      if (editable && !editor.isDestroyed) editor.setEditable(true, false);
      throw error;
    }
  }
}
