import { afterEach, expect, test } from "bun:test";
import { Editor, type JSONContent } from "@tiptap/core";
import { CellSelection, TableMap } from "@tiptap/pm/tables";
import { ChapterExtensions } from "../src/editor/chapter/chapter-extensions";
import { createFigureTable } from "../src/editor/utils/create-figure-table";
import {
  activeTable, insertTablePart, moveRestriction, moveTablePart, selectTablePart,
} from "../src/editor/extensions/table/interaction";
import { tableActions } from "../src/editor/context-menu/actions/table-action";
import { menuItems, tableHandleItems } from "../src/editor/context-menu/menu-items";

const editors: Editor[] = [];
afterEach(() => editors.splice(0).forEach(editor => editor.destroy()));

function model(prepare?: (rows: JSONContent[]) => void) {
  const figure = createFigureTable(4, 3, "Study");
  figure.attrs = { id: "study-table" };
  const rows = figure.content![1].content!;
  rows.forEach((row, i) => row.content!.forEach((cell, j) => {
    cell.attrs = { colwidth: [100.5 + j] };
    cell.content = [{ type: "paragraph", attrs: { id: `p-${i}-${j}` },
      content: [{ type: "text", text: `${i}-${j}` }] }];
  }));
  prepare?.(rows);
  const editor = new Editor({
    element: null, extensions: ChapterExtensions.contentSchema("attachment"),
    content: { type: "doc", content: [figure, { type: "paragraph" }] },
  });
  editors.push(editor);
  const pos = 1 + editor.state.doc.firstChild!.firstChild!.nodeSize;
  const table = () => editor.state.doc.nodeAt(pos)!;
  return { editor, pos, table };
}

test("grips select whole axes without changing source, including header cells", () => {
  const { editor, pos } = model();
  const before = editor.getJSON();
  selectTablePart(editor, pos, "column", 1);
  expect((editor.state.selection as CellSelection).isColSelection()).toBe(true);
  expect(activeTable(editor.state)?.left).toBe(1);
  selectTablePart(editor, pos, "row", 2);
  expect((editor.state.selection as CellSelection).isRowSelection()).toBe(true);
  selectTablePart(editor, pos, "table", 0);
  expect(activeTable(editor.state)).toMatchObject({ top: 0, left: 0, bottom: 4, right: 3 });
  expect(editor.getJSON()).toEqual(before);
});

test("boundary insertion ignores unrelated caret and preserves header and caption", () => {
  const { editor, pos, table } = model();
  insertTablePart(editor, pos, "row", 2);
  expect(table().child(2).textContent).toBe("");
  expect(table().child(3).textContent).toBe("2-02-12-2");
  insertTablePart(editor, pos, "column", 1);
  expect(table().firstChild!.child(1).type.name).toBe("tableHeader");
  expect(table().child(1).child(2).textContent).toBe("1-1");
  expect(editor.state.doc.firstChild!.firstChild!.textContent).toBe("Study");
  expect(TableMap.get(table()).width).toBe(4);
  editor.state.doc.check();
});

test("the cell menu clears only selected contents and keeps the table structure", () => {
  const { editor, pos, table } = model();
  const before = table();
  selectTablePart(editor, pos, "row", 2);
  const items = tableHandleItems(tableActions(editor, activeTable(editor.state)!));
  expect(items.some(item => item.type !== "separator" && item.danger)).toBe(false);
  const clear = items.find(item => item.type !== "separator" && item.label === "Clear cell contents");
  if (!clear || clear.type === "separator" || clear.type === "group") throw Error("Missing clear action");
  clear.onClick();
  expect(table().child(2).textContent).toBe("");
  expect(table().child(2).childCount).toBe(3);
  expect(table().child(2).child(1).attrs.colwidth).toEqual([101.5]);
  for (const index of [0, 1, 3]) expect(table().child(index).eq(before.child(index))).toBe(true);
  editor.state.doc.check();
});

test("movement carries authored nodes and widths and cannot cross the header", () => {
  const { editor, pos, table } = model();
  const before = editor.getJSON();
  selectTablePart(editor, pos, "row", 1);
  expect(moveRestriction(activeTable(editor.state)!, "row", -1)).toBe("header");
  moveTablePart(editor, "row", -1);
  expect(editor.getJSON()).toEqual(before);
  const source = table().child(1);
  moveTablePart(editor, "row", 1);
  expect(table().child(2).eq(source)).toBe(true);
  expect(activeTable(editor.state)?.top).toBe(2);
  selectTablePart(editor, pos, "column", 1);
  moveTablePart(editor, "column", 1);
  expect(table().child(2).child(2).eq(source.child(1))).toBe(true);
  expect(table().child(0).child(2).attrs.colwidth).toEqual([101.5]);
  expect(activeTable(editor.state)?.left).toBe(2);
  editor.state.doc.check();
});

test("merged boundaries block unsafe moves and explain the disabled item", () => {
  const { editor, pos } = model(rows => {
    rows[1].content![1].attrs = { colspan: 2, colwidth: [101.5, 102.5] };
    rows[1].content!.pop();
    rows[2].content![0].attrs = { rowspan: 2, colwidth: [100.5] };
    rows[3].content!.shift();
  });
  const before = editor.getJSON();
  selectTablePart(editor, pos, "column", 0);
  const area = activeTable(editor.state)!;
  expect(moveRestriction(area, "column", 1)).toBe("span");
  expect(tableActions(editor, area).some(item => item.section === "move" &&
    item.disabled && item.reason?.includes("merged"))).toBe(true);
  moveTablePart(editor, "column", 1);
  selectTablePart(editor, pos, "row", 1);
  expect(moveRestriction(activeTable(editor.state)!, "row", 1)).toBe("span");
  expect(editor.getJSON()).toEqual(before);
});

test("a nested grid uses its own actions and never deletes its enclosing figure", () => {
  const { editor } = model(rows => {
    rows[1].content![0].content!.push({
      type: "table", content: [{ type: "tableRow", content: [
        { type: "tableCell", content: [{ type: "paragraph" }] },
      ] }],
    });
  });
  let nested = 0;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "table") nested = pos;
  });
  selectTablePart(editor, nested, "row", 0);
  const area = activeTable(editor.state)!;
  expect(area.figure).toBeNull();
  const actions = tableActions(editor, area);
  const remove = actions.find(item => item.key === "delete-node")!;
  expect(remove.label).toBe("Delete grid");
  const items = menuItems(actions);
  expect(items[items.length - 1]).toMatchObject({ type: "group", id: "remove" });
  remove.onClick();
  expect(editor.state.doc.firstChild!.type.name).toBe("figureTable");
  expect(editor.state.doc.firstChild!.textContent).toContain("1-0");
  editor.state.doc.check();
});

test("Justify applies only to body cells with direct paragraphs in a mixed selection", () => {
  const { editor, pos, table } = model(rows => {
    const cell = rows[2].content![1];
    cell.content = [{ type: "orderedList", content: [{ type: "listItem", content: cell.content }] }];
    rows[0].content![1].attrs!.align = "center";
  });
  const before = table();
  const alignment = () => tableActions(editor, activeTable(editor.state)!)
    .filter(action => action.section === "align");
  selectTablePart(editor, pos, "row", 0);
  expect(alignment().some(action => action.label === "Justify")).toBe(false);
  expect(editor.can().setCellAlignmentJustify()).toBe(false);
  expect(editor.commands.setCellAlignmentJustify()).toBe(false);
  expect(table().eq(before)).toBe(true);
  selectTablePart(editor, pos, "column", 1);
  expect(alignment().map(action => action.label)).toEqual([
    "Align Left", "Align Center", "Align Right", "Justify",
  ]);
  const selection = editor.state.selection.toJSON();
  const justify = () => alignment().find(action => action.label === "Justify")!;
  justify().onClick();
  expect(editor.state.selection.toJSON()).toEqual(selection);
  expect(justify().active).toBe(true);
  for (const row of [0, 2]) expect(table().child(row).eq(before.child(row))).toBe(true);
  for (const row of [1, 3]) {
    const cell = table().child(row).child(1);
    expect(cell.attrs).toMatchObject({ align: "justify", colwidth: [101.5] });
    expect(cell.content.eq(before.child(row).child(1).content)).toBe(true);
    for (const col of [0, 2])
      expect(table().child(row).child(col).eq(before.child(row).child(col))).toBe(true);
  }
  const restored = editor.schema.nodeFromJSON(editor.getJSON());
  expect(restored.eq(editor.state.doc)).toBe(true);
  editor.commands.setCellAlignmentRight();
  expect(justify().active).toBe(false);
  expect(table().child(1).child(1).attrs.align).toBe("right");
  editor.state.doc.check();
});
