import { expect, test } from "bun:test";
import { getSchema, type JSONContent } from "@tiptap/core";
import { strFromU8 } from "fflate";
import { ChapterExtensions } from "../src/editor/chapter/chapter-extensions";
import { chapterSnapshotSource } from "../src/editor/chapter/snapshot-source";
import { pastedBulletList } from "../src/editor/extensions/list-item/ordered-list";
import { ContentFixer } from "../src/utils/content-fixer";
import { numberedLists } from "../src/utils/document-content";
import { SchemaWritter } from "../src/utils/htx/schema/schema-writter";
import { prepareDraftImport } from "../src/utils/htx/draft-transfer";

const legacy: JSONContent[] = [{
  type: "bulletList", attrs: { id: "main" }, content: [{
    type: "listItem", attrs: { id: "item" }, content: [
      { type: "paragraph", attrs: { id: "body" }, content: [{ type: "text", text: "First", marks: [{ type: "bold" }] }] },
      { type: "orderedList", attrs: { id: "nested", start: 4 }, content: [{
        type: "listItem", attrs: { id: "item2" }, content: [
          { type: "paragraph", attrs: { id: "child" }, content: [{ type: "text", text: "Fourth" }] },
        ],
      }] },
    ],
  }],
}];

test.each(["1", "attachment", "abstract", "foreword"])("chapter %s converts old bullets without modifying stored input", (chapter) => {
  const schema = getSchema(ChapterExtensions.contentSchema(chapter));
  expect(schema.nodes.bulletList).toBeUndefined();
  expect(schema.nodes.blockquote).toBeUndefined();
  const before = structuredClone(legacy);
  const fixed = schema.nodeFromJSON(ContentFixer(legacy, schema));
  const snapshot = chapterSnapshotSource(schema, legacy, chapter);
  expect(snapshot.firstChild!.eq(fixed.firstChild!)).toBe(true);
  expect(fixed.firstChild!.type.name).toBe("orderedList");
  expect(fixed.firstChild!.attrs).toMatchObject({ start: 1, id: "main" });
  expect(fixed.firstChild!.firstChild!.lastChild!.attrs).toMatchObject({ start: 4, id: "nested" });
  expect(fixed.textContent).toBe("FirstFourth");
  expect(legacy).toEqual(before);
});

test("archive output converts old lists even in unopened table cells and preserves the source", () => {
  const wrap = (content: JSONContent[]) => [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content }] }] }];
  const source = wrap(legacy);
  const before = structuredClone(source);
  const writer = new SchemaWritter();
  writer.putChapter("1", source);
  const output = JSON.parse(strFromU8(writer.getEntries()["files/chapters/1.json"]));
  expect(output).toEqual(wrap([{ ...legacy[0], type: "orderedList", attrs: { id: "main", start: 1 } }]));
  expect(numberedLists(output)).toBe(output);
  expect(source).toEqual(before);
});

test("import blocks nested quotes before writing a draft", async () => {
  const invalid = { document: { category: "1" }, chapters: [{ id: "1", content: [
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "blockquote", content: legacy }] }] },
  ] }] };
  await expect(prepareDraftImport(invalid as any, "test", [], "prefix")).rejects.toThrow("Unsupported document node: blockquote");
});

test("plain-text paste numbers nested bullets and leaves mixed prose alone", () => {
  const input = pastedBulletList("- First\r\n  * Nested\n  + More\n• Last")!;
  const schema = getSchema(ChapterExtensions.contentSchema("1"));
  const list = schema.nodeFromJSON(input);
  list.check();
  expect(list.childCount).toBe(2);
  expect(list.firstChild!.lastChild!.type.name).toBe("orderedList");
  expect(list.firstChild!.lastChild!.childCount).toBe(2);
  expect(list.lastChild!.textContent).toBe("Last");
  expect(pastedBulletList("Paragraph\n- line")).toBeUndefined();
  expect(pastedBulletList("1. keep numbering")).toBeUndefined();
});
