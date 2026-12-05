import { expect, test } from "bun:test";
import { recentDocuments } from "../src/utils/document-list";

const document = (id: string, date?: string): HighTexDocument => ({
  id,
  title: id,
  category: "1",
  altTitle: "",
  keywords: { indonesian: [], english: [] },
  config: {},
  ...(date ? { updatedAt: new Date(date) } : {}),
});

test("continue and recent navigation select the newest authored main document without mutating source", () => {
  const documents = [
    document("old", "2026-12-01"),
    document("new", "2026-12-04"),
    { ...document("branch", "2026-12-05"), parentId: "old" },
    {
      ...document("recovery", "2026-12-06"),
      recovery: {
        sourceDocumentId: "old",
        sourceTitle: "old",
        createdAt: 1,
        revision: "v1",
      },
    },
  ];
  const before = structuredClone(documents);
  expect(recentDocuments(documents).map((doc) => doc.id)).toEqual([
    "new",
    "old",
  ]);
  expect(documents).toEqual(before);
});

test("missing and invalid update dates do not invent a last-worked document", () => {
  expect(
    recentDocuments([document("missing"), document("invalid", "not-a-date")]),
  ).toEqual([]);
  expect(recentDocuments([])).toEqual([]);
});
