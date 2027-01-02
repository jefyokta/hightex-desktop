import { editorCatalog } from "@/workspaces/editor/catalog";
import { onAuthorChange } from "@/workspaces/editor/identity";
import { liveQuery } from "dexie";
import { ReferenceRepository } from "./reference-repository";
import { HighTexDB } from "./hightex-db";
import { contentAssets, LayoutChapterIndex } from "@/utils/content-assets";
import { isStaticVar } from "@/utils/is-static-var";
import { DocumentImageObserver } from "./document-image-observer";
import { editorNotifications } from "@/editor/notifications";

const fingerprint = (value: unknown): string =>
  JSON.stringify(value, (_, item) => {
    if (item && typeof item === "object" && !Array.isArray(item))
      return Object.fromEntries(
        Object.entries(item).sort(([a], [b]) => a.localeCompare(b)),
      );
    return item;
  });

/** Watch database snapshots, never editor instances or document/chapter globals. */
export function observeDocumentSources(
  ids: string[],
  onChange: () => void,
  signal: AbortSignal,
  options: {
    compareContent?: boolean;
    ignoreFileMetadata?: boolean;
    chapterBuffer?: { id: string; content(): unknown };
  } = {},
) {
  const db = HighTexDB.getInstance();
  const repository = new ReferenceRepository(db);
  let stopped = false;
  let initial = true;
  let baseline: string;
  let sequence = Promise.resolve();
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const ready = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const changed = () => {
    if (!stopped) onChange();
  };
  const failed = (error: unknown) => {
    if (!stopped) {
      reject(error);
      onChange();
    }
  };
  const images = new DocumentImageObserver(
    db.images,
    ids,
    changed,
    failed,
    options.compareContent !== false,
  );
  let index: LayoutChapterIndex | undefined;
  const subscription = liveQuery(() =>
    db.transaction(
      "r",
      [db.documents, db.chapters, db.cite, db.aliases, db.documentVariables],
      async () => {
        const chapters = await db.chapters
          .where("id")
          .startsWithAnyOf(ids.map((id) => `${id}.`))
          .toArray();
        const assets = options.chapterBuffer
          ? (index ??= new LayoutChapterIndex()).read(chapters, options.chapterBuffer.id)
          : { chapters, ...contentAssets(chapters) };
        const [documents, references, aliases, variables] = await Promise.all([
          db.documents.bulkGet(ids),
          repository.documentRecords(assets.references, Boolean(options.chapterBuffer)),
          db.aliases.where("documentId").anyOf(ids).toArray(),
          db.documentVariables
            .where("documentId")
            .anyOf(ids)
            .filter((row) => !isStaticVar(row.name))
            .toArray(),
        ]);
        return {
          documents,
          chapters: assets.chapters,
          references,
          aliases,
          variables,
          imageIds: assets.images,
        };
      },
    ),
  ).subscribe({
    next: (snapshot) => {
      sequence = sequence
        .then(async () => {
          if (stopped) return;
          const { imageIds, ...source } = snapshot;
          await images.watch(imageIds);
          if (stopped) return;
          if (options.compareContent === false) {
            if (initial) {
              initial = false;
              resolve();
            } else onChange();
            return;
          }
          const buffer = options.chapterBuffer;
          const documents = options.ignoreFileMetadata
            ? snapshot.documents.map((document) => {
                if (!document) return document;
                const { updatedAt: _, file: __, ...content } = document;
                return content;
              })
            : buffer
              ? snapshot.documents.map((document) => {
                  if (!document) return document;
                  const { updatedAt: _, ...content } = document;
                  return content;
                })
              : snapshot.documents;
          // Layout needs change detection, not a canonical archive digest. Native
          // JSON comparison avoids sorting every nested authored attribute on
          // each save; different key order can only cause a safe invalidation.
          const chapters = buffer
            ? snapshot.chapters.map((chapter) =>
                chapter.id === buffer.id && "content" in chapter &&
                JSON.stringify(chapter.content) ===
                  JSON.stringify(buffer.content())
                  ? { id: chapter.id, content: "current editor buffer" }
                  : chapter,
              )
            : snapshot.chapters;
          const next = (buffer ? JSON.stringify : fingerprint)({
            ...source,
            documents,
            chapters,
          });
          if (initial) {
            initial = false;
            baseline = next;
            resolve();
          } else if (next !== baseline) {
            baseline = next;
            onChange();
          }
        })
        .catch(failed);
    },
    error: failed,
  });
  const offAuthor = onAuthorChange(changed);
  const offDraft = editorNotifications.on("document:draft-changed", ({ documentId }) => {
    if (ids.includes(documentId)) changed();
  });
  const offCategories = editorCatalog.onChange(changed);
  const stop = () => {
    if (stopped) return;
    stopped = true;
    subscription.unsubscribe();
    images.dispose();
    offAuthor();
    offDraft();
    offCategories?.();
    signal.removeEventListener("abort", stop);
    reject(new DOMException("Comparison cancelled", "AbortError"));
  };
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  return { ready, stop };
}
