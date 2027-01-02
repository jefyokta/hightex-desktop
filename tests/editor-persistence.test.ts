import * as autosave from "../src/editor/event/local-autosave";
import * as reviewState from "../src/editor/review-state";
import { expect, test } from "bun:test";
import type { Editor, JSONContent } from "@tiptap/core";
import type { Chapter } from "../src/editor/chapter";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { chapterTrailingContent } from "../src/editor/chapter/trailing-content";
import { Selection } from "@tiptap/pm/state";
import { Schema } from "@tiptap/pm/model";

function loadSource<T>(file: string, modules: Record<string, unknown>): T {
  const sandbox = {
    setTimeout, clearTimeout,
    exports: {} as T,
    require: (name: string) => modules[name],
  };
  vm.runInNewContext(
    ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    sandbox,
  );
  return sandbox.exports;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const paragraph = (text: string): JSONContent[] => [
  { type: "paragraph", content: [{ type: "text", text }] },
];

function editorFixture() {
  const read = deferred<JSONContent[]>();
  const writes: JSONContent[][] = [];
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*" },
      text: {},
    },
  });
  const state = {
    doc: schema.nodeFromJSON({ type: "doc", content: [] }),
    schema,
    plugins: [],
  };
  const model = {
    isDestroyed: false,
    isEditable: true,
    state,
    setEditable(value: boolean) {
      this.isEditable = value;
    },
    getJSON() {
      return this.state.doc.toJSON() as JSONContent;
    },
    commands: {
      setContent(doc: JSONContent) {
        model.state.doc = model.state.schema.nodeFromJSON(doc);
      },
      fixTables() {},
    },
    view: {
      updateState(next: typeof state) {
        model.state = next;
      },
    },
  };
  const editor = model as unknown as Editor;
  const chapter = {
    document: {
      storage: {
        waitForChapter: async () => {},
        chapters: { get: async () => ({ id: "doc.4", content: await read.promise }) },
      },
    },
    query: { isNormalChapter: () => true },
    getId: () => "doc.4",
    sourceContent: (content: JSONContent[]) => content,
    setContent: async (content: JSONContent[]) => {
      writes.push(structuredClone(content));
    },
    restoreContent: async (content: JSONContent[]) => {
      writes.push(structuredClone(content));
    },
  } as unknown as Chapter;
  const normalizeUpdate = () => {
    void source.events.update({ editor });
  };
  const source = loadSource<typeof import("../src/editor/event")>(
    "../src/editor/event/index.ts",
    {
      "./local-autosave": autosave,
      "@/editor/review-state": reviewState,
      "../extensions/uuid/normalize-editor": {
        ensureUniqueId: () => normalizeUpdate?.(),
      },
      "@tiptap/pm/state": {
        Selection,
        EditorState: { create: (next: typeof state) => next },
      },
      "../chapter/trailing-content": { chapterTrailingContent },
      "@/utils/content-fixer": {
        ContentFixer: (content: JSONContent[]) => ({ type: "doc", content }),
      },
      "@/utils/convert-table-header-like": {
        convertTableHeaderLikeCells: () => {},
      },
      "@/utils/migrate-grid-to-table": {
        migrateGridToTable: async (content: JSONContent[]) => content,
      },
    },
  );
  return { ...source, read, writes, model, editor, chapter };
}

test("placeholder and normalization transactions cannot autosave before the chapter is loaded", async () => {
  const f = editorFixture();
  const initialized = f.events.create({ editor: f.editor, chapter: f.chapter });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([]);
  expect(f.model.isEditable).toBe(false);
  expect(f.getEditorChapter(f.editor)).toBeUndefined();

  f.read.resolve(paragraph("Original chapter four"));
  expect(await initialized).toBe(true);
  expect(f.writes).toEqual([]);
  expect(f.getEditorChapter(f.editor)).toBe(f.chapter);
  expect(f.model.isEditable).toBe(true);

  f.model.commands.setContent({
    type: "doc",
    content: paragraph("Edited chapter four"),
  });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([paragraph("Edited chapter four")]);
});

test("initial trailing normalization stays in the editor until an intentional edit is saved", async () => {
  const f = editorFixture();
  f.model.state.schema = new Schema({
    nodes: {
      doc: { content: "block+" },
      paragraph: { group: "block", content: "text*" },
      heading: { group: "block", content: "text*" },
      text: {},
    },
  });
  const input: JSONContent[] = [
    { type: "heading", content: [{ type: "text", text: "Empty chapter" }] },
  ];
  const before = JSON.stringify(input);
  f.read.resolve(input);
  expect(await f.events.create({ editor: f.editor, chapter: f.chapter })).toBe(
    true,
  );
  expect(f.model.getJSON().content?.map((node) => node.type)).toEqual([
    "heading",
    "paragraph",
  ]);
  expect(f.writes).toEqual([]);
  expect(JSON.stringify(input)).toBe(before);
  f.model.commands.setContent({
    type: "doc",
    content: [input[0], paragraph("Authored after opening")[0]],
  });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([
    [input[0], paragraph("Authored after opening")[0]],
  ]);
  expect(JSON.stringify(input)).toBe(before);
});

test("normalization-only flush keeps raw source and undo restores it without generated blocks", async () => {
  const f = editorFixture();
  f.read.resolve([]);
  await f.events.create({ editor: f.editor, chapter: f.chapter });
  const initial = f.model.getJSON();
  expect(initial.content?.map((node) => node.type)).toEqual(["paragraph"]);
  expect(f.getEditorChapterBuffer(f.editor)).toEqual({
    id: "doc.4",
    content: [],
  });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([]);
  f.model.commands.setContent({
    type: "doc",
    content: paragraph("Actual edit"),
  });
  await f.events.update({ editor: f.editor });
  expect(f.getEditorChapterBuffer(f.editor)?.content).toEqual(
    paragraph("Actual edit"),
  );
  f.model.commands.setContent(initial);
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([paragraph("Actual edit"), []]);
  expect(f.getEditorChapterBuffer(f.editor)?.content).toEqual([]);
  await f.events.update({ editor: f.editor });
  expect(f.writes).toHaveLength(2);
});

test("failed editor writes and original-source restoration remain retryable", async () => {
  const f = editorFixture();
  f.read.resolve([]);
  await f.events.create({ editor: f.editor, chapter: f.chapter });
  const initial = f.model.getJSON();
  let saves = 0,
    restores = 0;
  f.chapter.setContent = async () => {
    if (++saves === 1) throw Error("Save failed");
  };
  f.chapter.restoreContent = async () => {
    if (++restores === 1) throw Error("Restore failed");
  };
  f.model.commands.setContent({
    type: "doc",
    content: paragraph("Actual edit"),
  });
  await expect(f.events.update({ editor: f.editor })).rejects.toThrow(
    "Save failed",
  );
  await f.events.update({ editor: f.editor });
  expect(saves).toBe(2);
  f.model.commands.setContent(initial);
  await expect(f.events.update({ editor: f.editor })).rejects.toThrow(
    "Restore failed",
  );
  await f.events.update({ editor: f.editor });
  expect(restores).toBe(2);
  await f.events.update({ editor: f.editor });
  expect(restores).toBe(2);
});

test("undo queues original source while an earlier edit is still saving", async () => {
  const f = editorFixture();
  f.read.resolve([]);
  await f.events.create({ editor: f.editor, chapter: f.chapter });
  const initial = f.model.getJSON(),
    pending = deferred<void>();
  f.chapter.setContent = () => pending.promise;
  f.model.commands.setContent({
    type: "doc",
    content: paragraph("Pending edit"),
  });
  const edited = f.events.update({ editor: f.editor });
  f.model.commands.setContent(initial);
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([[]]);
  pending.resolve();
  await edited;
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([[]]);
  expect(f.getEditorChapterBuffer(f.editor)?.content).toEqual([]);
});

test("a late create callback cannot detach an already bound editor", async () => {
  const f = editorFixture();
  f.read.resolve(paragraph("Current"));
  await f.events.create({ editor: f.editor, chapter: f.chapter });
  expect(await f.events.create({
    editor: f.editor, chapter: f.chapter, isCurrent: () => false,
  })).toBe(false);
  expect(f.getEditorChapter(f.editor)).toBe(f.chapter);
});

test("a canceled load cannot populate, enable, or bind the old editor", async () => {
  const f = editorFixture();
  let current = true;
  const initialized = f.events.create({
    editor: f.editor,
    chapter: f.chapter,
    isCurrent: () => current,
  });
  current = false;
  f.read.resolve(paragraph("Obsolete content"));
  expect(await initialized).toBe(false);
  expect(f.model.getJSON().content ?? []).toEqual([]);
  expect(f.model.isEditable).toBe(false);
  expect(f.getEditorChapter(f.editor)).toBeUndefined();
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([]);
});

test("a failed chapter read never enables autosave or replaces stored content", async () => {
  const f = editorFixture();
  const initialized = f.events.create({ editor: f.editor, chapter: f.chapter });
  f.read.reject(new Error("Read failed"));
  await expect(initialized).rejects.toThrow("Read failed");
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([]);
  expect(f.model.isEditable).toBe(false);
  expect(f.getEditorChapter(f.editor)).toBeUndefined();
});

test("disposing an editor during loading prevents its pending create from enabling autosave", async () => {
  const f = editorFixture();
  const initialized = f.events.create({ editor: f.editor, chapter: f.chapter });
  f.events.destroy({ editor: f.editor });
  f.read.resolve(paragraph("Obsolete content"));
  expect(await initialized).toBe(false);
  expect(f.model.isEditable).toBe(false);
  expect(f.getEditorChapter(f.editor)).toBeUndefined();
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([]);
});

test("intentional clearing after loading is saved, while disposed editors cannot save", async () => {
  const f = editorFixture();
  f.read.resolve(paragraph("Original"));
  await f.events.create({ editor: f.editor, chapter: f.chapter });
  f.model.commands.setContent({ type: "doc", content: [] });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([[]]);
  f.events.destroy({ editor: f.editor });
  f.model.commands.setContent({
    type: "doc",
    content: paragraph("Late update"),
  });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([[]]);
  expect(f.getEditorChapter(f.editor)).toBeUndefined();
});

function storageFixture() {
  const transactions: ReturnType<typeof deferred<void>>[] = [];
  const stored = new Map<string, HighTexChapter>();
  const db = {
    chapters: {
      put: async (chapter: HighTexChapter) => {
        stored.set(chapter.id, chapter);
      },
    },
    documents: { update: async () => {} },
    transaction: (...args: unknown[]) => {
      const run = args[args.length - 1] as () => Promise<void>;
      const gate = deferred<void>();
      transactions.push(gate);
      return gate.promise.then(run);
    },
  };
  const { Storage } = loadSource<typeof import("../src/editor/storage")>(
    "../src/editor/storage/index.ts",
    {
      "./hightex-db": { HighTexDB: { getInstance: () => db } },
      "./chapter-repository": { ChapterRepository: class {} },
      "./document-repository": { DocumentRepository: class {} },
      "./document-assets": { DocumentAssets: class {} },
      "./reference-repository": { ReferenceRepository: class {} },
    },
  );
  return { storage: Storage.instance, transactions, stored };
}

test("chapter saves preserve write order, allow other chapters, and can be awaited before reload", async () => {
  const f = storageFixture();
  const first = f.storage.setChapter({
    id: "doc.1",
    content: paragraph("First"),
  });
  const latest = f.storage.setChapter({
    id: "doc.1",
    content: paragraph("Latest"),
  });
  const other = f.storage.setChapter({
    id: "doc.4",
    content: paragraph("Other"),
  });
  expect(f.transactions).toHaveLength(2);
  let finished = false;
  const flushed = f.storage.waitForChapter("doc.1").then(() => {
    finished = true;
  });
  f.transactions[1].resolve();
  await other;
  expect(f.stored.get("doc.4")?.content).toEqual(paragraph("Other"));
  expect(finished).toBe(false);
  f.transactions[0].resolve();
  await first;
  expect(f.transactions).toHaveLength(3);
  f.transactions[2].resolve();
  await latest;
  await flushed;
  expect(finished).toBe(true);
  expect(f.stored.get("doc.1")?.content).toEqual(paragraph("Latest"));
});

test("a failed save is reported without blocking the next chapter save", async () => {
  const f = storageFixture();
  const first = f.storage.setChapter({
    id: "doc.1",
    content: paragraph("First"),
  });
  const retry = f.storage.setChapter({
    id: "doc.1",
    content: paragraph("Retry"),
  });
  f.transactions[0].reject(new Error("Write failed"));
  await expect(first).rejects.toThrow("Write failed");
  expect(f.transactions).toHaveLength(2);
  f.transactions[1].resolve();
  await retry;
  await f.storage.waitForChapter("doc.1");
  expect(f.stored.get("doc.1")?.content).toEqual(paragraph("Retry"));
});

test("editing the body keeps the authored H1 in both the saved and buffered source", async () => {
  const f = editorFixture();
  f.model.state.schema = new Schema({
    nodes: {
      doc: { content: "block+" },
      paragraph: { group: "block", content: "text*" },
      heading: { group: "block", attrs: { level: {}, id: {} }, content: "text*" },
      text: {},
    },
  });
  const stored = {
    type: "heading", attrs: { level: 1, id: "chapter-one" },
    content: [{ type: "text", text: "Author title" }],
  };
  const visible = { ...stored, content: [{ type: "text", text: "Format title" }] };
  f.chapter.sourceContent = () => [visible];
  f.read.resolve([stored]);
  await f.events.create({ editor: f.editor, chapter: f.chapter });
  expect(f.model.state.doc.firstChild?.textContent).toBe("Format title");
  f.model.commands.setContent({ type: "doc", content: [visible, ...paragraph("Body")] });
  await f.events.update({ editor: f.editor });
  expect(f.writes).toEqual([[stored, ...paragraph("Body")]]);
  expect(f.getEditorChapterBuffer(f.editor)?.content).toEqual(f.writes[0]);
});

test("local status follows the newest revision and isolates document failures", async () => {
  const document = {};
  const status = autosave.localAutosave(document);
  const other = autosave.localAutosave({});
  const first = deferred<void>();
  const second = deferred<void>();
  const older = status.write("a", { content: [], persist: () => first.promise });
  const latest = status.write("a", { content: [], persist: () => second.promise });
  first.resolve();
  await older;
  expect(status.read()).toBe("pending");
  second.reject(Error("Disk full"));
  await expect(latest).rejects.toThrow("Disk full");
  await status.write("b", { content: [], persist: async () => {} });
  expect(autosave.localAutosave(document).read()).toBe("failed");
  expect(other.read()).toBe("saved");
  await status.write("a", { content: [], persist: async () => {} });
  expect(status.read()).toBe("saved");
  await status.retry();
  expect(status.unsaved("a")).toBeUndefined();
});

test("slow local writes show progress once and retry only the failed source", async () => {
  const status = new autosave.LocalAutosave();
  const states: string[] = [];
  const unsubscribe = status.subscribe(() => states.push(status.read()));
  let attempts = 0;
  const pending = deferred<void>();
  const write = status.write("a", {
    content: paragraph("Draft"),
    persist: async () => { if (++attempts === 1) await pending.promise; },
  });
  await Bun.sleep(550);
  expect(status.read()).toBe("saving");
  pending.reject(Error("Disk full"));
  await expect(write).rejects.toThrow("Disk full");
  expect(status.unsaved("a")).toEqual(paragraph("Draft"));
  await status.retry();
  unsubscribe();
  expect(states).toEqual(["pending", "saving", "failed", "pending", "saved"]);
  expect(attempts).toBe(2);
});

test("autosave flushes only the latest immutable snapshot per chapter before reading", async () => {
  const { storage, transactions, stored } = storageFixture();
  const enqueue = (id: string, text: string) =>
    storage.scheduleAutosave(id, async () => {
      await storage.setChapter({ id, content: paragraph(text) });
    });
  const first = enqueue("doc.1", "First");
  const last = enqueue("doc.1", "Last");
  const other = enqueue("doc.2", "Other");
  expect(transactions).toHaveLength(0);
  const read = storage.waitForChapter("doc.1");
  expect(transactions).toHaveLength(1);
  const exportReady = storage.waitForDocument("doc");
  expect(transactions).toHaveLength(2);
  transactions.forEach(gate => gate.resolve());
  await Promise.all([first, last, other, read, exportReady]);
  expect(stored.get("doc.1")?.content).toEqual(paragraph("Last"));
  expect(stored.get("doc.2")?.content).toEqual(paragraph("Other"));
});

test("a review follows a pending autosave even if that save fails", async () => {
  const { storage, transactions, stored } = storageFixture();
  const id = "doc.1";
  const save = storage.scheduleAutosave(id, async () => {
    await storage.setChapter({ id, content: paragraph("Draft") });
  });
  const review = storage.setChapter({ id, content: [] }, async () => paragraph("Review"));
  expect(transactions).toHaveLength(1);
  transactions[0].reject(new Error("Quota"));
  await expect(save).rejects.toThrow("Quota");
  expect(transactions).toHaveLength(2);
  transactions[1].resolve();
  await review;
  expect(stored.get(id)?.content).toEqual(paragraph("Review"));
});

test("the autosave window commits without an explicit flush", async () => {
  const { storage } = storageFixture();
  const written: number[] = [];
  const pending = [1, 2, 3].map(value => storage.scheduleAutosave("doc.1", async () => {
    written.push(value);
  }));
  await Promise.all(pending);
  expect(written).toEqual([3]);
});
