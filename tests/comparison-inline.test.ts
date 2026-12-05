import { expect, test } from "bun:test";
import { chapterInlineChanges } from "../src/editor/storage/comparison-inline";
import { chapterBlockChanges } from "../src/editor/storage/comparison-blocks";
import type { JSONContent } from "@tiptap/core";

const paragraph = (id: string, text: string): JSONContent => ({
  type: "paragraph",
  attrs: { id },
  content: [{ type: "text", text, marks: [{ type: "bold" }] }],
});

test("a word replacement across different identities retains context and authored marks/source", () => {
  const before = [paragraph("old", "ini kalimat lama")],
    after = [paragraph("new", "ini kalimat baru")];
  const source = JSON.stringify({ before, after });
  const inline = chapterInlineChanges(
    before,
    after,
    chapterBlockChanges(before, after).changes,
  );
  expect(inline.main.get(0)).toEqual([
    { type: "same", text: "ini kalimat " },
    { type: "removed", text: "lama" },
  ]);
  expect(inline.branch.get(0)).toEqual([
    { type: "same", text: "ini kalimat " },
    { type: "added", text: "baru" },
  ]);
  expect(JSON.stringify({ before, after })).toBe(source);
});

test("structural additions, formatting-only edits and atom-containing paragraphs keep block presentation", () => {
  const before = [paragraph("a", "same")],
    after = [paragraph("b", "same")];
  expect(
    chapterInlineChanges(
      before,
      after,
      chapterBlockChanges(before, after).changes,
    ).main.size,
  ).toBe(0);
  const atomic: JSONContent[] = [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Citation " },
        { type: "cite", attrs: { cite: "r" } },
      ],
    },
  ];
  expect(
    chapterInlineChanges(
      atomic,
      [paragraph("c", "Citation changed")],
      chapterBlockChanges(atomic, [paragraph("c", "Citation changed")]).changes,
    ).main.size,
  ).toBe(0);
  expect(
    chapterInlineChanges(
      before,
      [...after, paragraph("d", "extra")],
      [{ main: { from: 0, to: 1 }, branch: { from: 0, to: 2 } }],
    ).main.size,
  ).toBe(0);
});
