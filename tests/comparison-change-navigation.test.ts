import { expect, test } from "bun:test";
import {
  chapterBlockChanges,
  changedChapterBlocks,
} from "../src/editor/storage/comparison-blocks";

test("separate changed passages in one chapter have paired locations around unchanged context", () => {
  const before = [
    "heading",
    "old introduction",
    "long shared context",
    "old ending",
    "tail",
  ];
  const after = [
    "heading",
    "new introduction",
    "long shared context",
    "new ending",
    "tail",
  ];
  const original = structuredClone({ before, after });
  expect(chapterBlockChanges(before, after).changes).toEqual([
    { main: { from: 1, to: 2 }, branch: { from: 1, to: 2 } },
    { main: { from: 3, to: 4 }, branch: { from: 3, to: 4 } },
  ]);
  expect({ before, after }).toEqual(original);
});

test("insertions and deletions keep their counterpart's context without inventing a changed block", () => {
  expect(
    chapterBlockChanges(
      ["head", "shared", "removed", "tail"],
      ["head", "added", "shared", "tail"],
    ).changes,
  ).toEqual([
    { main: { from: 1, to: 1 }, branch: { from: 1, to: 2 } },
    { main: { from: 2, to: 3 }, branch: { from: 3, to: 3 } },
  ]);
  expect(chapterBlockChanges([], ["added", "another"]).changes).toEqual([
    { main: { from: 0, to: 0 }, branch: { from: 0, to: 2 } },
  ]);
  expect(chapterBlockChanges(["removed"], []).changes).toEqual([
    { main: { from: 0, to: 1 }, branch: { from: 0, to: 0 } },
  ]);
});

test("adjacent edits form one navigation stop; formatting and original highlight semantics remain visible", () => {
  const before = [{ text: "same", marks: ["italic"] }, { text: "old" }];
  const after = [{ text: "same", marks: ["bold"] }, { text: "new" }];
  const result = chapterBlockChanges(before, after);
  expect(result.changes).toEqual([
    { main: { from: 0, to: 2 }, branch: { from: 0, to: 2 } },
  ]);
  expect(changedChapterBlocks(before, after)).toEqual({
    main: result.main,
    branch: result.branch,
  });
  expect(chapterBlockChanges(before, before).changes).toEqual([]);
});

test("large unmatched middles keep a bounded conservative stop and aligned stable edges", () => {
  const before = [
    "head",
    ...Array.from({ length: 1000 }, (_, index) => `before-${index}`),
    "tail",
  ];
  const after = [
    "head",
    ...Array.from({ length: 1000 }, (_, index) => `after-${index}`),
    "tail",
  ];
  const result = chapterBlockChanges(before, after);
  expect(result.changes).toEqual([
    { main: { from: 1, to: 1001 }, branch: { from: 1, to: 1001 } },
  ]);
  expect(result.main.filter(Boolean)).toHaveLength(1000);
  expect(result.branch[0]).toBeFalse();
  expect(result.branch[result.branch.length - 1]).toBeFalse();
});
