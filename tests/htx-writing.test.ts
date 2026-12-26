import { expect, test } from "bun:test";
import { Editor } from "@tiptap/core";
import { Translator } from "@hightex/htx/translator";
import { ChapterExtensions } from "../src/editor/chapter/chapter-extensions";
import { ensureUniqueId } from "../src/editor/extensions/uuid/normalize-editor";
import { portableNodes, unwrap } from "../src/editor/htx";
import { typingWindow } from "../src/mcp/draft-typing";
import { writingWarnings } from "../src/mcp/warnings";
import { createFigureTable } from "../src/editor/utils/create-figure-table";

test("native table figures serialize at the chapter root and inside a list without editing their IDs", () => {
  const editor = new Editor({
    element: null,
    extensions: ChapterExtensions.contentSchema("1"),
    content: { type: "doc", content: [
      createFigureTable(2, 2),
      { type: "orderedList", content: [
        { type: "listItem", content: [{ type: "paragraph" }, createFigureTable(2, 2)] },
      ] },
    ] },
  });
  try {
    ensureUniqueId(editor);
    const source = editor.getJSON().content!;
    const original = structuredClone(source);
    const translator = new Translator({ chapterId: "1" });
    const markdown = unwrap(translator.serializeFragment(portableNodes(source)));
    const nodes = unwrap(translator.translateFragment(markdown));
    const table = nodes[0]!;
    const nested = nodes[1]!.content![0]!.content![1]!;
    expect(table.attrs?.figureId).toBe(source[0]!.attrs?.id);
    const item = source[1]!.content![0]!;
    if (!("content" in item)) throw Error("Expected a list item containing a table");
    expect(nested.attrs?.figureId).toBe(item.content![1]!.attrs?.id);
    expect(source).toEqual(original);
    expect(editor.getJSON().content).toEqual(original);
  } finally {
    editor.destroy();
  }
});

test("explicit figure IDs remain distinct from node IDs", () => {
  const nodes = portableNodes([{ type: "imageFigure", attrs: { id: "a", figureId: "b" } }]);
  expect(nodes[0]!.attrs).toEqual({ id: "a", figureId: "b" });
});

test("writing guidance distinguishes numbered tables and headings from nested grids and manual numbers", () => {
  const heading = (level: number, text: string) => ({
    type: "heading", attrs: { level }, content: [{ type: "text", text }],
  });
  const table = createFigureTable(2, 2);
  const item = { type: "listItem", content: [table] };
  expect(writingWarnings([heading(2, "2026 results"), heading(4, "1.1 Appendix"), item])).toEqual([]);
  const grid = table.content![1]!;
  expect(writingWarnings([heading(3, "1.2.3 Results"), { ...item, content: [grid, grid] }]))
    .toEqual(["numberedHeading", "standaloneTable"]);
});

test("typing keeps the revealed prefix through appends and final evaluation", () => {
  expect(typingWindow("one", "one two")).toEqual({ cursor: 3, end: 7 });
  const queued = typingWindow("one two", "one two three", { cursor: 5, end: 7 });
  expect(queued).toEqual({ cursor: 5, end: 13 });
  expect(typingWindow("one two three", "one two three", queued)).toEqual(queued);
});

test("a correction preserves unchanged text on both sides, including during evaluation", () => {
  const edited = typingWindow("a red car", "a blue car");
  expect(edited).toEqual({ cursor: 2, end: 6 });
  expect(typingWindow("a blue car", "a blue car", edited)).toEqual(edited);
  expect(typingWindow("a red car", "a car")).toEqual({ cursor: 2, end: 2 });
});
