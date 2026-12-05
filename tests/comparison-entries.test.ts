import { expect, test } from "bun:test";
import { comparisonEntries } from "../src/editor/storage/comparison-entries";
import type { DocumentComparison } from "../src/editor/storage/document-comparison";

const before = [
  { type: "paragraph", content: [{ type: "text", text: "Before" }] },
];
const after = [
  { type: "paragraph", content: [{ type: "text", text: "After" }] },
];
const comparison = {
  sources: {
    main: {
      chapters: [
        { id: "1", content: before },
        { id: "2", content: before },
        { id: "10", content: before },
      ],
    },
    branch: {
      chapters: [
        { id: "1", content: before },
        { id: "2", content: after },
        { id: "3", content: after },
      ],
    },
  },
  sections: [
    {
      key: "chapters",
      entries: [
        {
          key: "2",
          status: "modified",
          beforeNodes: before,
          afterNodes: after,
        },
        { key: "3", status: "added", afterNodes: after },
        { key: "10", status: "removed", beforeNodes: before },
      ],
    },
    {
      key: "config",
      entries: [
        { key: "margin", status: "modified", before: "20", after: "25" },
      ],
    },
  ],
} as DocumentComparison;

test("the default comparison keeps full chapter context and hides technical changes", () => {
  const entries = comparisonEntries(comparison, false);
  expect(entries.map((item) => item.entry.key)).toEqual(["1", "2", "3", "10"]);
  expect(entries.filter((item) => item.changed).map((item) => item.id)).toEqual(
    ["chapters:2", "chapters:3", "chapters:10"],
  );
  expect(entries[0].entry.beforeNodes).toBe(before);
  expect(entries[0].entry.afterNodes).toBe(before);
  expect(entries[1].entry).toBe(comparison.sections[0].entries[0]);
});

test("details adds the existing non-content changes without changing their meaning", () => {
  const entries = comparisonEntries(comparison, true);
  expect(entries[entries.length - 1]).toMatchObject({
    id: "config:margin",
    section: "config",
    changed: true,
  });
  expect(entries[entries.length - 1]?.entry).toBe(
    comparison.sections[1].entries[0],
  );
  expect(comparison.sources.main.chapters[0].content).toBe(before);
});

test("identical document content remains viewable without invented highlights", () => {
  const same = {
    ...comparison,
    sources: { main: comparison.sources.main, branch: comparison.sources.main },
    sections: [],
  };
  const entries = comparisonEntries(same, false);
  expect(entries).toHaveLength(3);
  expect(entries.every((item) => !item.changed)).toBeTrue();
  expect(entries[0].entry.beforeNodes).toBe(entries[0].entry.afterNodes);
});
