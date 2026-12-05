import "fake-indexeddb/auto";
import { afterAll, beforeAll, expect, test } from "bun:test";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { HighTexDB } from "../src/editor/storage/hightex-db";
import { Exporter } from "../src/utils/htx/exporter";
import { DocumentRecoveries } from "../src/editor/document/files/recoveries";
import {
  createDocumentBranch,
  listDocumentBranches,
} from "../src/editor/storage/document-branches";
import {
  emptyAuthorProfile,
  invalidateWorkspaceAuthorProfile,
} from "../src/utils/document-profile";
import { setCurrentLanguage } from "../src/utils/lang";

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = HighTexDB.getInstance();
const content = (text: string) => [
  { type: "paragraph", content: [{ type: "text", text }] },
];
beforeAll(async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: Object.assign(new EventTarget(), {
      hightex: {
        categories: async () => [
          {
            id: 1,
            name: "Thesis",
            variant: "thesis",
            chapters: [{ chapter: "1", title: "Introduction" }],
          },
        ],
      },
      profile: {
        get: async () => ({
          ...emptyAuthorProfile(),
          name: "Writer",
          isCloud: false,
        }),
        picture: async () => false,
      },
      editor: { has: async () => false },
    }),
  });
  invalidateWorkspaceAuthorProfile();
  await db.open();
  await db.documents.put({
    id: "main",
    title: "Original thesis",
    altTitle: "",
    category: "1",
    config: {},
    keywords: { indonesian: [], english: [] },
  });
  await db.chapters.put({
    id: "main.1",
    content: content("Unsaved original content"),
  });
});
afterAll(async () => {
  await db.delete();
  invalidateWorkspaceAuthorProfile();
  setCurrentLanguage("en");
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

test("autosave recovery is a branch of its document with the same creation time in its name", async () => {
  setCurrentLanguage("id");
  const source = (await db.documents.get("main"))!;
  const bytes = (await new Exporter(source.id).buildExport()).buffer;
  const baseline = JSON.stringify({
    document: source,
    chapters: await db.chapters.toArray(),
  });
  const recoveries = new DocumentRecoveries();
  const copy = await recoveries.preserve(source, bytes);
  const date = new Date(copy.recovery.createdAt),
    pad = (value: number) => String(value).padStart(2, "0");
  expect(copy.parentId).toBe(source.id);
  expect(copy.branchName).toBe(
    `Pemulihan autosave · ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}.${pad(date.getMinutes())}.${pad(date.getSeconds())}`,
  );
  expect(copy.recovery.sourceDocumentId).toBe(source.id);
  expect(copy.file).toBeUndefined();
  expect(
    (await listDocumentBranches(source.id)).some(
      (branch) => branch.id === copy.id,
    ),
  ).toBeTrue();
  expect(
    JSON.stringify({
      document: await db.documents.get("main"),
      chapters: await db.chapters.where("id").startsWith("main.").toArray(),
    }),
  ).toBe(baseline);
  const reused = await recoveries.preserve(source, bytes);
  expect(reused.id).toBe(copy.id);
  expect(reused.branchName).toBe(copy.branchName);
  expect(reused.recovery.createdAt).toBe(copy.recovery.createdAt);
  await db.chapters.put({
    id: `${copy.id}.1`,
    content: content("Keep edited recovery"),
  });
  const separate = await recoveries.preserve(source, bytes);
  expect(separate.id).not.toBe(copy.id);
  expect(separate.parentId).toBe(source.id);
  expect(separate.branchName).not.toBe(copy.branchName);
  expect((await db.chapters.get(`${copy.id}.1`))?.content).toEqual(
    content("Keep edited recovery"),
  );
});

test("recovery from an existing branch stays under the main document and retains its exact source identity", async () => {
  setCurrentLanguage("en");
  const source = await createDocumentBranch("main", "Student revision");
  const bytes = (await new Exporter(source.id).buildExport()).buffer;
  const recovery = await new DocumentRecoveries().preserve(source, bytes);
  expect(recovery.parentId).toBe("main");
  expect(recovery.recovery.sourceDocumentId).toBe(source.id);
  expect(recovery.branchName).toMatch(
    /^Autosave recovery · \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.\d{2}( \d+)?$/,
  );
  expect(
    (await listDocumentBranches(source.id)).some(
      (branch) => branch.id === recovery.id,
    ),
  ).toBeTrue();
});
