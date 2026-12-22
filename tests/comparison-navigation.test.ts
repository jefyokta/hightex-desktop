import { expect, test } from "bun:test";
import { comparisonNavigation, filterComparison } from "../src/editor/storage/comparison-navigation";
import type { ComparisonViewEntry } from "../src/editor/storage/comparison-entries";
import type { DocumentComparison } from "../src/editor/storage/document-comparison";

const describe = ({ entry, section }: ComparisonViewEntry) => ({ label: entry.key, group: section });
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const beforeNodes = ["Start", "Middle", "Removed", "End", "Old conclusion"].map(paragraph);
const afterNodes = ["Start", "Added", "Middle", "End", "New conclusion"].map(paragraph);
const comparison = {
  sources: {
    main: { chapters: [{ id: "1", content: beforeNodes }] },
    branch: { chapters: [{ id: "1", content: afterNodes }, { id: "2", content: [] }] },
  },
  sections: [
    { key: "chapters", entries: [
      {
        key: "1", status: "modified", beforeNodes, afterNodes,
        before: JSON.stringify(beforeNodes), after: JSON.stringify(afterNodes),
      },
      { key: "2", status: "added", after: "[]", afterNodes: [] },
    ] },
    { key: "document", entries: [
      { key: "title", status: "modified", before: "Original", after: "Final" },
    ] },
  ],
} as DocumentComparison;

test("one list owns summary counts, grouped rows, empty chapters and progress", () => {
  const original = structuredClone(comparison);
  const { hasChanges, stops } = comparisonNavigation(comparison, describe);
  expect(hasChanges).toBeTrue();
  const all = filterComparison(stops, "");
  expect(all.counts).toEqual({ added: 2, removed: 1, modified: 2 });
  expect(all.rows.map(([item, row]) => [item.id, row.length])).toEqual([
    ["chapters:1", 3], ["chapters:2", 1], ["document:title", 1],
  ]);
  expect(all.matches.map((stop) => stop.status)).toEqual(["added", "removed", "modified", "added", "modified"]);
  expect(all.matches[1].range?.main).toEqual({ from: 2, to: 3 });
  expect(comparison).toEqual(original);
});

test("search matches both versions, ignores unchanged context and intersects status", () => {
  const { stops } = comparisonNavigation(comparison, describe);
  expect(filterComparison(stops, "  OLD   conclusion ").matches).toEqual([stops[2]]);
  expect(filterComparison(stops, "New conclusion").matches[0]).toBe(stops[2]);
  expect(filterComparison(stops, "Middle").matches).toHaveLength(0);
  expect(filterComparison(stops, "Original").matches[0]).toBe(stops[4]);
  const added = filterComparison(stops, "chapters", "added");
  expect(added.matches.map((stop) => stop.item.id)).toEqual(["chapters:1", "chapters:2"]);
  expect(added.counts).toEqual({ added: 2, removed: 1, modified: 1 });
  expect(filterComparison(stops, "old", "removed").rows).toHaveLength(0);
});

test("identical chapters remain readable with no invented change counts", () => {
  const model = comparison.sources.main;
  const { stops, hasChanges } = comparisonNavigation({
    ...comparison, sources: { main: model, branch: model }, sections: [],
  }, describe);
  expect(hasChanges).toBeFalse();
  expect(stops[0].status).toBeUndefined();
  expect(stops[0].item.entry.beforeNodes).toBe(beforeNodes);
  expect(filterComparison(stops, "").counts).toEqual({ added: 0, removed: 0, modified: 0 });
});
