import { expect, test } from "bun:test";
import { cloudDocumentLabels } from "../src/cloud/document-labels";

const categories = [{ id: 1, name: "Thesis" }, { id: 2, name: "Proposal" }];
const document: HighTexDocument = {
  id: "a", title: "Same _title_", altTitle: "", category: "1", config: {},
  updatedAt: new Date("2026-12-08T12:34:00Z"),
  keywords: { indonesian: [], english: [] },
};

test("identical visible titles show the same distinction in the picker and confirmation", () => {
  const copy = { ...document, id: "b", category: "2", title: "Same title" };
  const another = { ...document, id: "c", title: "Different" };
  const labels = cloudDocumentLabels([document, copy, another], categories, "en");
  expect(labels.details.get("a")).toContain("Thesis");
  expect(labels.details.get("a")).toContain("2026");
  expect(labels.details.get("b")).toContain("Proposal");
  expect(labels.label(document)).toContain(labels.details.get("a")!);
  expect(labels.label(copy)).toContain(labels.details.get("b")!);
  expect(labels.label(another)).toBe("Different");
});

test("time ties are distinguishable even when the list is reordered or data is missing", () => {
  const a = { ...document, updatedAt: undefined };
  const b = { ...a, id: "b", updatedAt: new Date("invalid") };
  const first = cloudDocumentLabels([a, b], [], "id");
  const next = cloudDocumentLabels([b, a], [], "id");
  expect(first.label(a)).not.toBe(first.label(b));
  expect(first.label(a)).toBe(next.label(a));
  expect(first.label(b)).toBe(next.label(b));
  expect(first.label(b)).not.toMatch(/Invalid Date|undefined/);
});
