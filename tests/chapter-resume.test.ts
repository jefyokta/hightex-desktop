import { expect, test } from "bun:test";
import { ChapterReadingPosition } from "../src/editor/chapter/reading-position";
import {
  editorChapterPath,
  isEditorDocumentPath,
} from "../src/workspaces/editor-navigation";

const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

test("a new preference owner restores the last displayed chapter per document without touching source", () => {
  const storage = memory(),
    positions = new ChapterReadingPosition(() => storage);
  expect(positions.read("main")).toBeUndefined();
  positions.remember("main", "2");
  positions.remember("branch", "attachment");
  const reopened = new ChapterReadingPosition(() => storage);
  expect(reopened.read("main")).toBe("2");
  expect(reopened.read("branch")).toBe("attachment");
  expect(
    Array.from(storage.values.keys()).every((key) =>
      key.startsWith("hightex:reading:v1:"),
    ),
  ).toBeTrue();
  expect(new ChapterReadingPosition(memory).read("main")).toBeUndefined();
});

test("historical versions cannot replace a document's authored resume target", () => {
  const storage = memory(),
    positions = new ChapterReadingPosition(() => storage);
  expect(positions.remember("main", "2", null)).toBeTrue();
  const baseline = Array.from(storage.values);
  expect(positions.remember("main", "1", "archive-1")).toBeFalse();
  expect(positions.read("main")).toBe("2");
  expect(Array.from(storage.values)).toEqual(baseline);
});

test("unreadable or unavailable preferences fall back without overwriting the unreadable record on read", () => {
  const storage = memory(),
    positions = new ChapterReadingPosition(() => storage);
  positions.remember("main", "2");
  const key = Array.from(storage.values.keys())[0];
  for (const raw of [
    "broken",
    "null",
    '{"version":2,"chapter":"3"}',
    '{"version":1,"chapter":3}',
  ]) {
    storage.values.set(key, raw);
    expect(positions.read("main")).toBeUndefined();
    expect(storage.values.get(key)).toBe(raw);
  }
  const denied = new ChapterReadingPosition(() => {
    throw Error("Storage unavailable");
  });
  expect(denied.read("main")).toBeUndefined();
  expect(denied.remember("main", "2")).toBeFalse();
  const quota = new ChapterReadingPosition(() => ({
    getItem: () => null,
    setItem: () => {
      throw Error("Quota");
    },
  }));
  expect(quota.remember("main", "2")).toBeFalse();
  expect(positions.remember("main", "")).toBeFalse();
});

test("canonical chapter routes retain own-document navigation and encode each path segment", () => {
  const path = editorChapterPath("doc one", "section two", "version 1");
  expect(path).toBe("/document/doc%20one/section%20two/version%201");
  expect(isEditorDocumentPath(path, "doc one")).toBeTrue();
  expect(isEditorDocumentPath(path, "other")).toBeFalse();
});
