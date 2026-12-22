import { expect, test } from "bun:test";
import type { JSONContent } from "@tiptap/core";
import { chapterInlineChanges, type ChapterHighlights } from "../src/editor/storage/comparison-inline";
import { chapterBlockChanges } from "../src/editor/storage/comparison-blocks";
import { diffText } from "../src/editor/storage/comparison-text";

const text = (value: string, mark?: string): JSONContent => ({
  type: "text", text: value, ...(mark && { marks: [{ type: mark }] }),
});
const block = (type: string, ...content: JSONContent[]): JSONContent => ({ type, content });
const p = (id: string, ...content: JSONContent[]): JSONContent => ({
  ...block("paragraph", ...content), attrs: { id },
});
const compare = (before: JSONContent[], after: JSONContent[]) =>
  chapterInlineChanges(before, after, chapterBlockChanges(before, after).changes);
const ranges = (side: ChapterHighlights, index = 0) =>
  side.get(index)?.flatMap(leaf => leaf.ranges) ?? [];

test("one changed word across marks and differing identities preserves context and source", () => {
  const before = [p("old", text("ini kalimat la", "bold"), text("ma"))];
  const after = [p("new", text("ini kalimat ba", "bold"), text("ru"))];
  const source = structuredClone({ before, after });
  const result = compare(before, after);
  expect(ranges(result.main)).toEqual([{ from: 12, to: 16, kind: "removed" }]);
  expect(ranges(result.branch)).toEqual([{ from: 12, to: 16, kind: "added" }]);
  expect({ before, after }).toEqual(source);
});

test("marks on part of a word are independent of other edits", () => {
  const result = compare(
    [p("a", text("hasil lama"))],
    [p("a", text("ha"), text("sil", "italic"), text(" baru"))],
  );
  expect(ranges(result.branch)).toEqual([
    { from: 2, to: 5, kind: "format" }, { from: 6, to: 10, kind: "added" },
  ]);
  expect(ranges(result.main)[0]).toEqual({ from: 2, to: 5, kind: "format" });
});

test("inline objects are single units even if their resolved labels are long", () => {
  for (const type of ["cite", "variable", "refComponent", "mathInline"]) {
    const content = (word: string, key: string) =>
      [p("a", { type, attrs: { key } }, { type: "hardBreak" }, text(word + " akhir"))];
    expect(ranges(compare(content("lama", "a"), content("baru", "a")).branch))
      .toEqual([{ from: 2, to: 6, kind: "added" }]);
    expect(ranges(compare(content("sama", "a"), content("sama", "b")).main))
      .toEqual([{ from: 0, to: 1, kind: "removed" }]);
  }
});

test("ordered list insertions do not offset edits inside nested bullet lists", () => {
  const item = (value: string) => block("listItem", p(value, text(value)));
  const nested = (value: string) => block("listItem", p("outer", text("Title")),
    block("bulletList", block("listItem", p("inner", text("Kata " + value)))));
  const result = compare(
    [block("orderedList", item("first"), nested("lama"))],
    [block("orderedList", item("first"), item("inserted"), nested("baru"))],
  );
  expect(ranges(result.branch)).toEqual([{ from: 5, to: 9, kind: "added" }]);
  expect(result.branch.get(0)?.map(leaf => leaf.whole)).toEqual([undefined, "added", undefined, undefined]);
});

test("caption and merged cell changes stay local, images and equations remain whole", () => {
  const figure = (value: string) => block("figureTable", block("figcaption", text("Tabel " + value)),
    block("table", block("tableRow", {
      ...block("tableHeader", p("h", text("Judul"))), attrs: { colspan: 2 },
    }), block("tableRow", block("tableCell", p("a", text("Sama"))),
      block("tableCell", p("b", text("Sel " + value))))));
  const content = (word: string) => [figure(word), block("imageFigure",
    { type: "image", attrs: { src: word } }, block("figcaption", text("Caption"))),
    { type: "blockMath", attrs: { latex: word } }];
  const result = compare(content("lama"), content("baru"));
  expect(result.branch.get(0)?.map(leaf => leaf.ranges.length)).toEqual([1, 0, 0, 1]);
  expect(result.main.get(1)?.map(leaf => leaf.whole)).toEqual(["removed", undefined]);
  expect(result.branch.get(2)?.[0].whole).toBe("added");
});

test("a split or merge preserves matching words and maps offsets to their own paragraphs", () => {
  const single = [p("a", text("Awal teks akhir lama"))];
  const many = [p("a", text("Awal teks")), p("b", text("akhir baru"))];
  expect(ranges(compare(single, many).branch, 1)).toEqual([{ from: 6, to: 10, kind: "added" }]);
  expect(ranges(compare(many, single).branch)).toEqual([{ from: 16, to: 20, kind: "added" }]);
});

test("one-sided blocks retain structural presentation and pure word additions have a paired anchor", () => {
  const before = [p("a", text("satu tiga"))];
  expect(compare([], before).branch.size).toBe(0);
  expect(compare(before, []).main.size).toBe(0);
  const result = compare(before, [p("a", text("satu dua tiga"))]);
  expect(result.main.get(0)?.[0].anchor).toBe(5);
  expect(ranges(result.main)).toEqual([]);
  expect(ranges(result.branch)).toEqual([{ from: 5, to: 8, kind: "added" }]);
  const spacing = compare(before, [p("a", text("satu  tiga"))]);
  expect(ranges(spacing.branch)).toEqual([{ from: 4, to: 6, kind: "added" }]);
});

test("distant edits in long paragraphs leave the intervening phrase intact", () => {
  const middle = " Teks yang sama. ".repeat(750);
  const before = "awal" + middle + "lama", after = "baru" + middle + "akhir";
  expect(diffText(before, after)).toEqual([
    { type: "removed", text: "awal" }, { type: "added", text: "baru" },
    { type: "same", text: middle },
    { type: "removed", text: "lama" }, { type: "added", text: "akhir" },
  ]);
});

test("unequal groups with replaced IDs align similar paragraphs around a new paragraph", () => {
  const before = [p("a", text("Pendapatan bulanan lama")), p("b", text("Nilai rata lama"))];
  const after = [p("d", text("Pendapatan bulanan baru")), p("e", text("Sisipan")),
    p("f", text("Nilai rata terkini"))];
  const result = compare(before, after);
  expect(ranges(result.branch, 0)).toEqual([{ from: 19, to: 23, kind: "added" }]);
  expect(result.branch.get(1)?.[0].whole).toBe("added");
  expect(ranges(result.branch, 2)).toEqual([{ from: 11, to: 18, kind: "added" }]);
});

test("an ambiguous pairing falls back to whole paragraphs", () => {
  const result = compare([p("a", text("Tekanan lama"))],
    [p("x", text("Tekanan luar")), p("y", text("Tekanan dalam"))]);
  expect(result.main.get(0)?.[0].whole).toBe("removed");
  expect(result.branch.get(1)?.[0].whole).toBe("added");
});

test("a split with no word edits only needs a margin indicator", () => {
  const result = compare([p("a", text("Awal teks akhir kalimat"))],
    [p("a", text("Awal teks")), p("b", text("akhir kalimat"))]);
  expect(result.branch.size).toBe(2);
  expect(result.contentChanges.size).toBe(0);
  expect(ranges(result.branch, 1)).toEqual([]);
});
