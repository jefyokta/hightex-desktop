import "fake-indexeddb/auto";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { HighTexDB } from "../src/editor/storage/hightex-db";
import { Storage } from "../src/editor/storage";
import { Document } from "../src/editor/document";
import { Chapter } from "../src/editor/chapter";
import { emptyAuthorProfile } from "../src/utils/document-profile";
import { activeDocument } from "../src/editor/active-document";
import { EditorSession } from "../src/editor/session";
import { ChapterRepository } from "../src/editor/storage/chapter-repository";
import { DocumentIdentities } from "../src/editor/document/identities";
import { DocumentRecoveries } from "../src/editor/document/files/recoveries";
import { DocumentFileSource } from "../src/editor/document/files/source";
import { desktopSource } from "../src/workspaces/editor/archives";
import { DocumentCategoryChange } from "../src/editor/storage/document-category-change";
import { CategoryChapterPlan } from "../src/editor/storage/category-chapter-plan";
import { ActionCanceled } from "../src/exception/action-canceled";
import { DocumentCategoryFormat } from "../src/editor/storage/document-category-format";
import { CategoryDesktopUpdateRequired, CategoryPackageUnavailable } from "../src/exception/category-package-error";
import { HighTexImporter } from "../src/utils/import-v2";
import { sha256Bytes } from "../src/utils/sha256";
import { Exporter } from "../src/utils/htx/exporter";
import { prepareDocumentBranch } from "../src/editor/storage/document-branches";
import { captureDraft, installDraft, prepareDraftImport } from "../src/utils/htx/draft-transfer";
import { readImportModel } from "../src/utils/htx/import-model";
import { strToU8, unzipSync, zipSync } from "fflate";
import { categoryFixture } from "./helpers/category-archive.cjs";

const categories: Category[] = [
  {
    id: 1,
    name: "Thesis",
    variant: "thesis",
    chapters: [
      { chapter: "1", title: "Introduction" },
      { chapter: "4", title: "Results" },
    ],
  },
];
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalSelection = activeDocument.getState();
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = HighTexDB.getInstance();
const api: {
  categories: () => Promise<Category[]>;
  category?: (id: string) => Promise<Category | undefined>;
  categoryPackage?: HighTexCategoryAPI["categoryPackage"];
  latestCategoryFormat?: HighTexCategoryAPI["latestCategoryFormat"];
} = { categories: async () => categories };

beforeAll(async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      hightex: api,
      profile: {
        get: async () => ({ ...emptyAuthorProfile(), isCloud: false }),
        picture: async () => false,
      },
    }),
  });
  await db.open();
});

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
  api.categories = async () => categories;
  delete api.category;
  delete api.categoryPackage;
  delete api.latestCategoryFormat;
  for (const id of ["active", "background"])
    await db.documents.put({
      id,
      title: id,
      altTitle: id,
      category: "1",
      config: {},
      keywords: { indonesian: [], english: [] },
    });
  await db.chapters.put({
    id: "active.1",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Original chapter one" }],
      },
    ],
  });
});

test("a preview with matching IDs cannot redirect a loaded chapter's reads or saves", async () => {
  const owner = new Document("active");
  const chapter = new Chapter({ document: owner, documentId: owner.id, chapter: "1", isolated: true });
  const preview = new HighTexDB(`preview-${crypto.randomUUID()}`, false);
  const previewRow = { id: chapter.getId(), content: [{ type: "paragraph", attrs: { id: "preview" } }] };
  await preview.chapters.put(previewRow);
  const restore = preview.bindPreview();
  try {
    const temporary = Storage.instance;
    expect(owner.storage).not.toBe(temporary);
    expect(await temporary.chapters.get(chapter.getId())).toEqual(previewRow);
    expect(await chapter.query.isCreated()).toEqual(await db.chapters.get(chapter.getId()));
    const content = [{ type: "paragraph", attrs: { id: "edited" } }];
    await chapter.restoreContent(content);
    expect((await db.chapters.get(chapter.getId()))?.content).toEqual(content);
    expect(await preview.chapters.get(chapter.getId())).toEqual(previewRow);
  } finally {
    restore();
    await preview.delete();
  }
  expect(owner.storage).toBe(Storage.instance);
});

test("citation observation follows print order and reads references from the same commit", async () => {
  const references = Storage.instance.references;
  await db.cite.put({ key: "live", bib: "buffer" });
  await db.chapters.put({ id: "active.4", content: [{ type: "cite", attrs: { cite: "old" } }] });
  const seen: string[][] = [];
  let stop!: () => void;
  try {
    await new Promise<void>((resolve, reject) => {
      stop = references.watchCitations(
        "active",
        () => ["active.4", "active.1"],
        (id, content) => [{ keys: [id === "active.1" ? "live" : content[0].attrs!.cite] }],
        (groups, records) => groups.map(group => records.get(group.keys[0]) ?? "missing"),
        {
          next(values) {
            seen.push(values);
            if (seen.length === 1) {
              void db.transaction("rw", db.chapters, db.cite, async () => {
                await db.chapters.put({ id: "active.4", content: [{ type: "cite", attrs: { cite: "new" } }] });
                await db.cite.put({ key: "new", bib: "saved" });
              }).catch(reject);
            } else resolve();
          },
          error: reject,
        },
      );
    });
    expect(seen).toEqual([["missing", "buffer"], ["saved", "buffer"]]);
  } finally {
    stop?.();
  }
});

test("preserves a local format pin across reload, settings writes and a local fork without changing archive bytes", async () => {
  const packets = new Map<string, Uint8Array>();
  api.categoryPackage = async (digest, identity) => {
    const bytes = packets.get(digest);
    if (!bytes) throw Error("Package is missing from the offline cache");
    return { identity, bytes };
  };
  async function install(resourceVersion: string) {
    const bytes = zipSync({
      "manifest.json": strToU8(JSON.stringify({
        format: "hightex-category",
        schemaVersion: 1,
        categoryId: 1,
        resourceVersion,
        entrypoint: "format.json",
        assets: [],
      })),
      "format.json": strToU8("{}"),
    });
    const digest = await sha256Bytes(bytes);
    packets.set(digest, bytes);
    return { categoryId: 1, resourceVersion, digest };
  }

  const initial = await db.documents.get("active");
  expect(initial).toBeDefined();
  expect(await DocumentCategoryFormat.openPinnedArchive(initial!)).toBeUndefined();
  const exportedBefore = (await new Exporter("active").buildExport()).buffer;
  const a = await install("0.1.0");
  await Promise.all([
    DocumentCategoryFormat.pin("active", a, db),
    DocumentCategoryFormat.pin("active", a, db),
  ]);
  const b = await install("0.2.0");
  await expect(DocumentCategoryFormat.pin("active", b, db)).rejects.toThrow("different pinned category format");
  await expect(DocumentCategoryFormat.pin("missing", a, db)).rejects.toThrow("category changed");

  const archive = await new Exporter("active").buildExport();
  expect(archive.buffer).toEqual(exportedBefore);
  const entries = unzipSync(archive.buffer);
  expect(JSON.parse(new TextDecoder().decode(entries["manifest.json"])).document.category).toBe("1");
  expect(archive.document.categoryFormat).toEqual(a);
  const branch = await prepareDocumentBranch(archive.document, "Fork", archive.buffer);
  expect(branch.state.document.categoryFormat).toEqual(a);
  const recoveries = new DocumentRecoveries();
  const unpinned = await recoveries.preserve(initial!, archive.buffer);
  const restored = await recoveries.preserve(archive.document, archive.buffer);
  expect(restored.id).not.toBe(unpinned.id);
  expect((await db.documents.get(restored.id))?.categoryFormat).toEqual(a);
  expect((await recoveries.preserve(archive.document, archive.buffer)).id).toBe(restored.id);

  const beforeImport = await captureDraft(db, "active");
  const prepared = await prepareDraftImport(readImportModel(archive.buffer), "active", categories, "same_category_");
  await installDraft(db, prepared, beforeImport);
  expect((await db.documents.get("active"))?.categoryFormat).toEqual(a);

  await db.updateDocument({ ...initial!, title: "Saved from an older settings draft" });
  db.close();
  await db.open();
  const saved = (await db.documents.get("active"))!;
  expect(saved.categoryFormat).toEqual(a);
  expect((await DocumentCategoryFormat.openPinnedArchive(saved))?.manifest.resourceVersion).toBe(a.resourceVersion);
  packets.delete(a.digest);
  await expect(DocumentCategoryFormat.openPinnedArchive(saved)).rejects.toBeInstanceOf(CategoryPackageUnavailable);
  const importWithMissingPackage = await HighTexImporter.create(
    new File([new Uint8Array(archive.buffer)], "same-category.hightex"),
    "/fixture/same-category.hightex",
  );
  await expect(importWithMissingPackage.import()).rejects.toBeInstanceOf(CategoryPackageUnavailable);
  expect(await db.documents.get("active")).toEqual(saved);
  expect((await db.documents.get("active"))?.categoryFormat).toEqual(a);
  await db.updateDocument({ ...saved, category: "2" });
  expect((await db.documents.get("active"))?.categoryFormat).toBeUndefined();
});

afterAll(async () => {
  await db.delete();
  activeDocument.select(originalSelection.document, originalSelection.chapter);
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

test("category change preserves matching IDs, adds an empty sixth chapter and confirms before removing it", async () => {
  const five = unzipSync(categoryFixture(1));
  const format = JSON.parse(new TextDecoder().decode(five["format.json"]));
  format.navigation = format.navigation.filter(({ id }: CategoryNavigation) => id !== "6");
  format.print.chapters.pop();
  five["format.json"] = strToU8(JSON.stringify(format));
  const packages = [zipSync(five), categoryFixture(2)];
  const pins = await Promise.all(packages.map(async (bytes, index) => ({
    categoryId: index + 1, digest: await sha256Bytes(bytes), resourceVersion: "1.0.0",
  })));
  api.latestCategoryFormat = async (id) => ({ status: "ready", identity: pins[id - 1] });
  api.categoryPackage = async (_, identity) => ({ identity, bytes: packages[identity.categoryId - 1] });
  const selection = (id: number) => ({ category: { ...categories[0], id } });
  await DocumentCategoryFormat.prepareStored("active", db);
  const original = (await db.documents.get("active"))!;
  const first = await db.chapters.get("active.1");
  const change = new DocumentCategoryChange(db, async () => true);
  await change.apply(original, selection(2));
  expect(await db.chapters.get("active.6")).toEqual({ id: "active.6", content: [] });
  const updated = (await db.documents.get("active"))!;
  expect(updated.categoryFormat).toEqual({ ...pins[1], archiveSchemaVersion: 3 });
  const sixth = { id: "active.6", content: [{ type: "paragraph" }] };
  await db.chapters.put(sixth);
  await db.chapters.put({ ...sixth, id: "active.6.history" });
  const cancel = new DocumentCategoryChange(db, async (options) => {
    expect(typeof options === "string" ? options : options.desc).toContain("Chapter 6");
    return false;
  });
  await expect(cancel.apply(updated, selection(1))).rejects.toBeInstanceOf(ActionCanceled);
  expect(await db.documents.get("active")).toEqual(updated);
  expect(await db.chapters.get("active.6")).toEqual(sixth);
  const race = new DocumentCategoryChange(db, async () => {
    await db.chapters.update("active.6", { content: [] });
    return true;
  });
  const conflict = await race.apply(updated, selection(1)).catch((error) => error);
  expect(conflict.description).toBeTruthy();
  expect(await db.documents.get("active")).toEqual(updated);
  await db.chapters.put(sixth);
  const fail = () => { throw Error("Failed category write"); };
  db.documents.hook("updating", fail);
  try {
    const error = await change.apply(updated, selection(1)).catch((cause) => cause);
    expect(error.message).toBe("Failed category write");
  } finally {
    db.documents.hook("updating").unsubscribe(fail);
  }
  expect(await db.chapters.get("active.6")).toEqual(sixth);
  expect(await db.documents.get("active")).toEqual(updated);
  await change.apply(updated, selection(1));
  expect(await db.chapters.get("active.1")).toEqual(first);
  expect(await db.chapters.get("active.6")).toBeUndefined();
  expect(await db.chapters.get("active.6.history")).toBeDefined();
  expect((await db.documents.get("active"))?.categoryFormat).toEqual(original.categoryFormat);
});

test("print order remaps renamed chapters without taking an exact ID from another position", () => {
  const rows = ["intro", "methods"].map((key) => ({ id: "doc." + key, content: [{ type: "paragraph" }] }));
  const plan = new CategoryChapterPlan("doc", rows, ["intro", "methods"], ["first", "methods"], ["first", "methods"]);
  expect(plan.moved).toEqual([{ ...rows[0], id: "doc.first" }]);
  expect(plan.obsolete).toEqual(["doc.intro"]);
  expect(plan.removed).toEqual([]);
});

test("opening with a mandatory category update only changes metadata after checking authored chapters", async () => {
  const bytes = categoryFixture();
  const identity = { categoryId: 1, resourceVersion: "1.0.0", digest: await sha256Bytes(bytes) };
  const original = await db.documents.get("active");
  const chapter = await db.chapters.get("active.1");
  if (!original || !chapter) throw Error("Missing fixture document");
  api.latestCategoryFormat = async () => ({ status: "blocked", identity, reason: "download" });
  await expect(DocumentCategoryFormat.prepareStored("active", db)).rejects.toMatchObject({
    identity, reason: "download",
  });
  expect(await db.documents.get("active")).toEqual(original);

  api.latestCategoryFormat = async () => ({ status: "blocked", identity, reason: "desktop-version", minDesktopVersion: "99.0.0" });
  await expect(DocumentCategoryFormat.prepareStored("active", db)).rejects.toBeInstanceOf(CategoryDesktopUpdateRequired);
  expect(await db.documents.get("active")).toEqual(original);

  api.latestCategoryFormat = async () => ({ status: "ready", identity });
  api.categoryPackage = async () => ({ identity, bytes, legacyLayout: true });
  await db.chapters.put({ id: "active.old-chapter", content: [{ type: "paragraph" }] });
  await expect(DocumentCategoryFormat.prepareStored("active", db)).rejects.toMatchObject({
    identity, reason: "conflict",
  });
  expect(await db.documents.get("active")).toEqual(original);
  await db.chapters.delete("active.old-chapter");

  const categoryFormat: DocumentCategoryFormatIdentity = { ...identity, archiveSchemaVersion: 3 };
  await expect(DocumentCategoryFormat.prepareStored("active", db)).resolves.toEqual(categoryFormat);
  expect(await db.documents.get("active")).toEqual({ ...original, categoryFormat });
  expect(await db.chapters.get("active.1")).toEqual(chapter);
  api.latestCategoryFormat = async () => { throw Error("Unexpected update during deferred session"); };
  await DocumentCategoryFormat.prepareStored("active", db, identity);
  const pinned = { category: "1", categoryFormat };
  await DocumentCategoryFormat.assertExportRevision(pinned, identity.digest, new AbortController().signal);
  const resolved = await DocumentCategoryFormat.readPinned(pinned);
  expect(resolved?.archive.legacyLayout).toBe(true);
  expect(await DocumentCategoryFormat.readCustom(pinned, resolved)).toBeUndefined();

  const { buffer } = await new Exporter("active").buildExport();
  const model = readImportModel(buffer);
  expect(model.manifest).toMatchObject({
    schema_version: 3,
    document: { category: "1", categoryFormat: { resourceVersion: identity.resourceVersion, digest: identity.digest } },
  });
  delete api.latestCategoryFormat;
  const reopened = await prepareDraftImport(model, "copy", categories, "copy_");
  expect(reopened.state.document.categoryFormat).toEqual(categoryFormat);
  expect(reopened.state.chapters[0]?.content).toEqual(chapter.content);

  const legacy = new Exporter("active", { format: "json", ext: "ht" });
  const { buffer: previousFile } = await legacy.buildExport();
  await db.documents.update("active", { file: "/fixture/format-upgrade.hightex" });
  const source = new DocumentFileSource(desktopSource);
  await source.saved("active", buffer, 123, previousFile);
  expect((await source.status("active", buffer)).modified).toBe(true);
  await source.saved("active", buffer, 124);
  expect((await source.status("active", buffer)).modified).toBe(false);

  api.categoryPackage = async () => { throw Error("Archive unavailable"); };
  await expect(prepareDraftImport(model, "copy", categories, "copy_")).rejects.toBeInstanceOf(CategoryPackageUnavailable);
});

test("an editor session discards a late draft load without disturbing a newer chapter", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const signals: AbortSignal[] = [];
  const session = new EditorSession("active", {
    async prepareDraft(id, signal) {
      expect(id).toBe("active");
      signals.push(signal);
      if (signals.length === 1) await pending;
    },
    holdFormat: () => undefined,
  });
  try {
    const old = session.open({ chapter: "1" });
    const current = await session.open({ chapter: "4" });
    expect(signals[0].aborted).toBe(true);
    release();
    expect(await old).toBeUndefined();
    expect(current && "chapter" in current && current.chapter.getId()).toBe("active.4");
    expect(Document.current?.getId()).toBe("active.4");
  } finally {
    release();
    session.close();
  }
  expect(Document.current).toBeUndefined();
});

test("a version skips draft setup and only a resume request redirects a missing chapter", async () => {
  const session = new EditorSession("active", {
    async prepareDraft() { throw Error("Version must not prepare the current draft"); },
    holdFormat: () => undefined,
  });
  const previous = activeDocument.getState();
  try {
    const missing = { chapter: "removed", version: "v1" };
    await expect(session.open(missing)).rejects.toThrow("Invalid chapter removed");
    expect(await session.open({ ...missing, allowFallback: true })).toEqual({ redirect: "1" });
    expect(activeDocument.getState()).toBe(previous);
    await session.open({ version: "v1" });
    expect(Document.current?.getId()).toBe("active.1.v1");
  } finally {
    session.close();
  }
});

test("alias hints stay with their owning document across changes and reloads", async () => {
  const a = new Document("active");
  const b = new Document("background");
  await a.aliases.set("API", "First");
  await b.aliases.set("API", "Second");
  await Promise.all([a.aliases.load(), b.aliases.load()]);
  expect(a.aliases.hints.get("API")).toBe("First");
  expect(b.aliases.hints.get("API")).toBe("Second");
  await a.aliases.remove("API");
  await a.aliases.load();
  expect(a.aliases.hints.has("API")).toBe(false);
  expect(b.aliases.hints.get("API")).toBe("Second");
});

test("activation publishes a coherent selection and only its owner can release it", async () => {
  const first = await new Document("active").warm({ activate: false });
  const second = await new Document("active").warm({ activate: false });
  first.activate(first.chapters[0]);
  const chapter = second.chapters[0];
  const observed: unknown[] = [];
  const capture = () => observed.push([
    Document.instance, Document.current, Chapter.instance, activeDocument.getState().chapter,
  ]);
  window.addEventListener("document:warmed", capture);
  window.addEventListener("chapter:created", capture);
  const unsubscribe = activeDocument.subscribe(capture);
  try {
    second.activate(chapter);
    first.destroy();
    expect(observed).toHaveLength(3);
    for (const selection of observed)
      expect(selection).toEqual([second, chapter, chapter, chapter]);
    expect(second.ready).toBe(true);
    expect(() => second.activate(first.chapters[0])).toThrow("another document");
    expect(Document.current).toBe(chapter);
    second.destroy();
    second.destroy();
    expect(observed).toHaveLength(4);
    expect(observed[3]).toEqual([undefined, undefined, undefined, null]);
  } finally {
    unsubscribe();
    window.removeEventListener("document:warmed", capture);
    window.removeEventListener("chapter:created", capture);
  }
});

test("loading a document without activating it preserves the active editor and binds every chapter to its owner", async () => {
  const active = await new Document("active").warm();
  const chapter = active.chapters.find((item) => item.getChapter() === "1")!;
  Document.setCurrentChapter(chapter);
  let activated = 0;
  const onWarmed = () => {
    activated++;
  };
  window.addEventListener("document:warmed", onWarmed);
  try {
    const background = await new Document("background").warm({
      activate: false,
    });
    expect(background.ready).toBe(true);
    expect(
      background.chapters.every((item) => item.document === background),
    ).toBe(true);
    expect(Document.instance).toBe(active);
    expect(Document.current).toBe(chapter);
    expect(Chapter.instance).toBe(chapter);
    expect(activeDocument.getState().chapter).toBe(chapter);
    expect(activated).toBe(0);
    background.activate();
    expect(Document.instance).toBe(background);
    expect(Document.current).toBeUndefined();
    expect(Chapter.instance).toBeUndefined();
    expect(activated).toBe(1);
  } finally {
    window.removeEventListener("document:warmed", onWarmed);
  }
});

test("a slower obsolete load cannot replace the selected document or chapter", async () => {
  let release!: () => void;
  let started!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  let calls = 0;
  api.categories = async () => {
    if (++calls === 1) {
      started();
      await held;
    }
    return categories;
  };
  const obsolete = new Document("background").warm({ activate: false });
  await entered;
  const active = await new Document("active").warm({ activate: false });
  active.activate();
  const chapter = active.chapters.find((item) => item.getChapter() === "4")!;
  Document.setCurrentChapter(chapter);
  release();
  await obsolete;
  expect(Document.instance).toBe(active);
  expect(Document.current).toBe(chapter);
  expect(Chapter.instance).toBe(chapter);
  expect(activeDocument.getState().chapter).toBe(chapter);
  expect(
    JSON.stringify((await db.chapters.get("active.1"))?.content),
  ).toContain("Original chapter one");
});

test("creating an already saved chapter, including concurrent calls, never clears its content", async () => {
  const doc = await new Document("active").warm({ activate: false });
  const chapter = doc.chapters.find((item) => item.getChapter() === "1")!;
  const original = await db.chapters.get("active.1");
  await Promise.all([chapter.query.create(), chapter.query.create()]);
  expect(await db.chapters.get("active.1")).toEqual(original);
});

test("a versioned document binds normal and static chapters to that version without activating them", async () => {
  const active = await new Document("active").warm();
  const version = await new Document("active", "v1").warm({ activate: false });
  expect(Document.instance).toBe(active);
  expect(
    version.chapters.every((chapter) => chapter.document === version),
  ).toBe(true);
  expect(
    version.chapters.every((chapter) => chapter.getId().endsWith(".v1")),
  ).toBe(true);
  expect(
    JSON.stringify((await db.chapters.get("active.1"))?.content),
  ).toContain("Original chapter one");
});

test("editing initialization repairs all saved chapter IDs before any chapter is mounted", async () => {
  const content = [
    {
      type: "paragraph",
      attrs: { id: "shared-anchor" },
      content: [{ type: "text", text: "Keep this text" }],
    },
  ];
  await db.chapters.bulkPut([
    { id: "active.1", content },
    { id: "active.4", content },
  ]);
  const background = await new Document("active").warm({ activate: false });
  expect((await db.chapters.get("active.4"))?.content[0].attrs?.id).toBe(
    "shared-anchor",
  );
  expect(background.identities.reserved("active.1").has("shared-anchor")).toBe(
    true,
  );
  const editing = await new Document("active").warm({
    activate: false,
    forEditing: true,
  });
  const first = await db.chapters.get("active.1"),
    other = await db.chapters.get("active.4");
  expect(first?.content[0].attrs?.id).toBe("shared-anchor");
  expect(other?.content[0].attrs?.id).not.toBe("shared-anchor");
  expect(other?.content[0].content).toEqual(content[0].content);
  expect(
    editing.identities.reserved("active.1").has(other!.content[0].attrs!.id),
  ).toBe(true);
  expect(
    await editing.identities.prepare("active", ["active.1", "active.4"], new Map([
      ["active.1", new Set(["paragraph"])],
      ["active.4", new Set(["paragraph"])],
    ])),
  ).toBe(0);
  expect(await db.chapters.get("active.4")).toEqual(other);
});

test("identity repair rolls back every chapter and reservations if persistence fails", async () => {
  const input = ["1", "4"].map((id) => ({
    id: `active.${id}`,
    content: [{ type: "paragraph", attrs: { id: "123:legacy" } }],
  }));
  await db.chapters.bulkPut(input);
  const identities = new DocumentIdentities(new ChapterRepository(db));
  await identities.load(input.map(({ id }) => id));
  const fail = () => {
    throw Error("Failed identity write");
  };
  db.chapters.hook("updating", fail);
  try {
    await expect(
      identities.prepare(
        "active",
        input.map(({ id }) => id),
        new Map(input.map(({ id }) => [id, new Set(["paragraph"])])),
      ),
    ).rejects.toThrow("Failed identity write");
  } finally {
    db.chapters.hook("updating").unsubscribe(fail);
  }
  expect(await db.chapters.bulkGet(input.map(({ id }) => id))).toEqual(input);
  expect(identities.reserved("active.1").has("123:legacy")).toBe(true);
});

test("an incomplete category list can recover the requested category before warming the document", async () => {
  const requested: string[] = [];
  api.categories = async () => [{ ...categories[0], id: 2 }];
  api.category = async (id) => {
    requested.push(id);
    return categories[0];
  };
  const doc = await new Document("active").warm({ activate: false });
  expect(doc.ready).toBe(true);
  expect(doc.category?.id).toBe(1);
  expect(requested).toEqual(["1"]);
  expect(
    JSON.stringify((await db.chapters.get("active.1"))?.content),
  ).toContain("Original chapter one");
});
