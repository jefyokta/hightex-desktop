import "fake-indexeddb/auto";
import { afterAll, beforeAll, expect, test } from "bun:test";
import Dexie from "dexie";
import { indexedDB, IDBKeyRange } from "fake-indexeddb";
import { HighTexDB } from "../src/editor/storage/hightex-db";

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const db = new HighTexDB("images-" + crypto.randomUUID());
beforeAll(async () => { await db.open(); });
afterAll(async () => { await db.delete(); });

test("same content reuses the immutable record within one document", async () => {
  const id = await db.saveImage(new Blob(["hello world"]), "one");
  const record = await db.images.get(id);
  expect(id).toMatch(/^[0-9a-f]{64}$/);
  expect(record?.documentId).toBe("one");
  expect(await record?.blob.text()).toBe("hello world");
  expect(record?.createdAt).toBeGreaterThan(0);
  expect(await db.saveImage(new Blob(["hello world"]), "one")).toBe(id);
  expect((await db.images.get(id))?.createdAt).toBe(record?.createdAt);
  expect(await db.saveImage(new Blob(["different"]), "one")).not.toBe(id);
});

test("another document cannot overwrite image ownership", async () => {
  const blob = new Blob(["same content"]);
  const first = await db.saveImage(blob, "one");
  const second = await db.saveImage(blob, "two");
  expect(second).not.toBe(first);
  await db.deleteDocument("one");
  expect(await db.getBlob(first)).toBeNull();
  expect(await (await db.getBlob(second))?.text()).toBe("same content");
});

test("legacy shared keys survive deletion of the original owner", async () => {
  await db.images.put({ id: "legacy", documentId: "owner", blob: new Blob(["legacy bytes"]), createdAt: 1 });
  await db.chapters.put({ id: "other.4", content: [{ type: "image", attrs: { src: "legacy" } }] });
  await db.deleteDocument("owner");
  expect(await (await db.getBlob("legacy"))?.text()).toBe("legacy bytes");
});
