import { expect, test } from "bun:test";
import { loadSource } from "./helpers/load-source";
import type { CapturedDocumentArchive } from "../src/editor/files";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function saveFixture() {
  let changed!: () => void;
  const observers: AbortSignal[] = [];
  let listeners = 0;
  const { DocumentSaving } = loadSource<
    typeof import("../src/editor/document/files/saving")
  >(new URL("../src/editor/document/files/saving.ts", import.meta.url), {
    "@/editor/notifications": { editorNotifications: { on: () => {
      listeners++;
      return () => { listeners--; };
    } } },
    "../../document-drafts": { documentDrafts: { has: () => false } },
    "../../storage/document-source-observer": {
      observeDocumentSources: (_ids: string[], callback: () => void, signal: AbortSignal) => {
        observers.push(signal);
        changed = callback;
        return { ready: Promise.resolve() };
      },
    },
    sonner: {
      toast: {
        error: () => {
          throw Error("Unexpected failure");
        },
      },
    },
    "@/utils/lang": { t: (key: string) => key },
  });
  const files: ConstructorParameters<typeof DocumentSaving>[0] = {
    status: async () => ({ modified: false, missing: false }),
    bind: async () => {},
    saved: async () => {},
    reloadFromSource: async () => {},
  };
  return { DocumentSaving, files, changed: () => changed(), observers, listeners: () => listeners };
}

test("reopening the same file discards late initialization and unwires each listener once", async () => {
  const { DocumentSaving, files, observers, listeners } = saveFixture();
  const previous = deferred<Awaited<ReturnType<typeof files.status>>>();
  files.status = () => previous.promise;
  const saving = new DocumentSaving(files, async () => ({ status: "cancelled" }));
  const old = saving.start("doc", new Uint8Array());
  files.status = async () => ({ missing: false, modified: false, path: "/new" });
  await saving.start("doc", new Uint8Array());
  previous.resolve({ missing: true, modified: true, path: "/old" });
  await old;
  expect(saving.read().path).toBe("/new");
  expect(observers).toHaveLength(1);
  expect(listeners()).toBe(2);
  saving.stop();
  saving.stop();
  expect(listeners()).toBe(0);
  expect(observers[0].aborted).toBe(true);
  expect(saving.read()).toEqual({ ready: false, saving: false, modified: true, missing: false });
});

test("late status errors and reads cannot replace the latest result", async () => {
  const { DocumentSaving, files } = saveFixture();
  const saving = new DocumentSaving(files, async () => ({ status: "cancelled" }));
  await saving.start("doc", new Uint8Array());
  const first = deferred<void>();
  files.status = async () => {
    await first.promise;
    throw Error("stale read");
  };
  const stale = saving.reconcile();
  files.status = async () => ({ missing: false, modified: true, path: "/current" });
  await saving.reconcile();
  first.resolve();
  await stale;
  expect(saving.read().error).toBeUndefined();
  expect(saving.read().path).toBe("/current");
  saving.stop();
});

test("a late successful save records the old file without unlocking the new save", async () => {
  const { DocumentSaving, files } = saveFixture();
  const first = deferred<DocumentSaveResult>();
  const second = deferred<DocumentSaveResult>();
  const writes: string[] = [];
  files.saved = async (id) => { writes.push(id); };
  const saving = new DocumentSaving(files, (_, name) =>
    name === "old" ? first.promise : second.promise,
  );
  const archive = (id: string) => ({
    document: { id }, buffer: new Uint8Array([1]), fileName: id,
  } as CapturedDocumentArchive);
  await saving.start("old", new Uint8Array());
  const old = saving.save(archive("old"));
  await saving.start("new", new Uint8Array());
  const current = saving.save(archive("new"));
  first.resolve({ status: "saved", filePath: "/old", savedAt: 123 });
  await old;
  expect(writes).toEqual(["old"]);
  expect(saving.read().saving).toBe(true);
  expect(saving.read().path).toBeUndefined();
  second.resolve({ status: "cancelled" });
  await current;
  expect(saving.read().saving).toBe(false);
  saving.stop();
});

test("Save As records only the captured bytes after the writer confirms the save", async () => {
  const { DocumentSaving, files } = saveFixture();
  const archive = {
    document: { id: "doc" },
    buffer: new Uint8Array([1, 2]),
    fileName: "sample.hightex",
  } as CapturedDocumentArchive;
  const writes: unknown[] = [];
  const updates: unknown[] = [];
  files.bind = async (...args) => { updates.push(args); };
  files.saved = async (...args) => { updates.push(args); };
  const pending = deferred<DocumentSaveResult>();
  const saving = new DocumentSaving(files, (...args) => {
    writes.push(args);
    return pending.promise;
  });
  const first = saving.save(archive, "save-as");
  expect(await saving.save(archive)).toEqual({ status: "cancelled" });
  expect(writes).toEqual([[archive.buffer, archive.fileName, "save-as"]]);
  expect(updates).toEqual([]);
  pending.resolve({ status: "saved", filePath: "/copy.hightex", savedAt: 123 });
  await first;
  expect(updates).toEqual([["doc", "/copy.hightex"], ["doc", archive.buffer, 123]]);
  expect(saving.read()).toMatchObject({ saving: false, path: "/copy.hightex" });
});

test("committed undo rechecks status after a stale read without hashing every edit", async () => {
  const { DocumentSaving, files, changed } = saveFixture();
  const status = (modified: boolean) => ({
    modified,
    missing: false,
    path: "/fixture.hightex",
  });
  let initial = false, reads = 0;
  const pending: ReturnType<typeof deferred<ReturnType<typeof status>>>[] = [];
  files.status = () => {
    if (++reads <= 2) return Promise.resolve(status(false));
    const result = deferred<ReturnType<typeof status>>();
    pending.push(result);
    return result.promise;
  };
  const saving = new DocumentSaving(files, async () => ({ status: "cancelled" }));
  await saving.start("doc", new Uint8Array());
  const unwatch = saving.watchChapter({
    snapshot: () => ({ id: "doc.2", content: [] }),
    isInitial: () => initial,
    flush: async () => {},
  });
  saving.changed();
  changed();
  changed();
  expect(reads).toBe(2);
  expect(saving.read().modified).toBe(true);
  initial = true;
  changed();
  changed();
  expect(reads).toBe(4);
  pending[0].resolve(status(false));
  await Promise.resolve();
  await Promise.resolve();
  expect(saving.read().modified).toBe(true);
  pending[1].resolve(status(false));
  await Promise.resolve();
  await Promise.resolve();
  expect(saving.read().modified).toBe(false);
  // Another field can remain modified even when the current chapter was undone.
  changed();
  pending[2].resolve(status(true));
  await Promise.resolve();
  await Promise.resolve();
  expect(saving.read().modified).toBe(true);
  unwatch();
  saving.stop();
});
