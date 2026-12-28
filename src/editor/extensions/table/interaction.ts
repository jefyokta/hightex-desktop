import type { Editor } from "@tiptap/core";
import { Fragment, type Node } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import {
  addColumn, addRow, cellAround, CellSelection, selectedRect, TableMap,
  type TableRect,
} from "@tiptap/pm/tables";
import { tableHeaderRowCount } from "@/document-content/table-headers";

export type TableAxis = "row" | "column";
export type TableScope = TableAxis | "cell" | "table";

/** Justification belongs to direct paragraphs inside body cells only. */
export function canJustifyCell(cell: Node) {
  return cell.type.name === "tableCell" &&
    cell.content.content.some(child => child.type.name === "paragraph");
}

/** Resolve the innermost editable table, even in an inline mark or a nested grid. */
export function activeTable(state: EditorState) {
  const { selection } = state;
  const cell = selection instanceof CellSelection
    ? selection.$anchorCell
    : cellAround(selection.$from);
  if (!cell) return null;
  if (!(selection instanceof CellSelection) && !selection.empty &&
      cellAround(selection.$to)?.pos !== cell.pos) return null;
  const pos = cell.before(-1);
  const parent = state.doc.resolve(pos).parent;
  const figure = parent.type.name === "figureTable" ? parent : null;
  return { ...selectedRect(state), pos, cell: cell.pos, figure };
}

export type ActiveTable = NonNullable<ReturnType<typeof activeTable>>;

export function selectTablePart(editor: Editor, pos: number, scope: TableScope, index: number) {
  const { state, view } = editor;
  const table = state.doc.nodeAt(pos);
  if (!table || table.type.spec.tableRole !== "table" || !editor.isEditable) return;
  const map = TableMap.get(table);
  const offset = scope === "cell" ? index - pos - 1
    : map.map[scope === "row" ? index * map.width : scope === "column" ? index : 0];
  if (offset == null) return;
  const first = pos + 1 + offset;
  const last = scope === "row" ? (index + 1) * map.width - 1
    : scope === "column" ? (map.height - 1) * map.width + index : map.map.length - 1;
  const selection = CellSelection.create(state.doc, first,
    scope === "cell" ? first : pos + 1 + map.map[last]);
  view.dispatch(state.tr.setSelection(selection));
  if (editor.isInitialized) view.focus();
}

/** Edge buttons insert at the indicated boundary, independently of the caret. */
export function insertTablePart(editor: Editor, pos: number, axis: TableAxis, index: number) {
  const { state, view } = editor;
  const table = state.doc.nodeAt(pos);
  if (!table || table.type.spec.tableRole !== "table" || !editor.isEditable) return;
  const map = TableMap.get(table);
  if (index < 0 || index > (axis === "row" ? map.height : map.width)) return;
  const rect: TableRect = {
    table, tableStart: pos + 1, map, top: 0, left: 0, bottom: map.height, right: map.width,
  };
  const tr = (axis === "row" ? addRow : addColumn)(state.tr, rect, index);
  const next = tr.doc.nodeAt(pos)!;
  const after = TableMap.get(next);
  const start = pos + 1;
  // Prefer a new cell over a spanning cell that simply grew across the boundary.
  const slots = axis === "row"
    ? after.map.slice(index * after.width, (index + 1) * after.width)
    : Array.from({ length: after.height }, (_, row) => after.map[row * after.width + index]);
  const inserted = slots.filter((offset, i) => index === 0 || offset !== after.map[
    axis === "row" ? (index - 1) * after.width + i : i * after.width + index - 1
  ]);
  if (axis === "row" && index === 0 && state.doc.resolve(pos).parent.type.name === "figureTable") {
    for (const offset of inserted) {
      const cell = next.nodeAt(offset)!;
      tr.setNodeMarkup(start + offset, state.schema.nodes.tableHeader, cell.attrs);
    }
  }
  if (inserted.length) {
    tr.setSelection(TextSelection.near(tr.doc.resolve(start + inserted[0] + 1)));
  }
  view.dispatch(closeHistory(tr));
  if (editor.isInitialized) view.focus();
}

function headerRows(table: Node, numbered: boolean) {
  return tableHeaderRowCount(table.content.content.map(row =>
    row.content.content.map(cell => ({
      header: cell.type.spec.tableRole === "header_cell",
      rowspan: cell.attrs.rowspan,
    }))), numbered);
}

/** Keep row identity, header types and fractional widths attached to their content. */
export function moveRestriction(area: ActiveTable, axis: TableAxis, delta: -1 | 1) {
  const { table, map, top, bottom, left, right, figure } = area;
  const row = axis === "row";
  const from = row ? top : left;
  const to = from + delta;
  if ((row ? bottom : right) - from !== 1) return "single";
  if (to < 0 || to >= (row ? map.height : map.width)) return "edge";
  if (row) {
    const headers = headerRows(table, !!figure);
    if ((from < headers) !== (to < headers)) return "header";
  }
  for (let i = 0; i < (row ? map.width : map.height); i++) {
    for (const index of [from, to]) {
      const offset = map.map[row ? index * map.width + i : i * map.width + index];
      const cell = table.nodeAt(offset)!;
      if (cell.attrs[row ? "rowspan" : "colspan"] > 1) return "span";
    }
  }
  return null;
}

export function moveTablePart(editor: Editor, axis: TableAxis, delta: -1 | 1) {
  const { state, view } = editor;
  const area = activeTable(state);
  if (!area || !editor.isEditable || moveRestriction(area, axis, delta)) return;
  const { pos, table, map } = area;
  const from = axis === "row" ? area.top : area.left;
  const to = from + delta;
  const rows = [...table.content.content];
  if (axis === "row") {
    [rows[from], rows[to]] = [rows[to], rows[from]];
  } else {
    const columnAt = new Map<number, number>();
    map.map.forEach((offset, i) => {
      if (!columnAt.has(offset)) columnAt.set(offset, i % map.width);
    });
    let rowStart = 0;
    rows.forEach((row, i) => {
      // A rowspan may occupy a slot without owning a node in this row.
      const cells: { cell: Node; column: number }[] = [];
      row.forEach((cell, offset) => {
        const col = columnAt.get(rowStart + 1 + offset)!;
        cells.push({ cell, column: col === from ? to : col === to ? from : col });
      });
      cells.sort((a, b) => a.column - b.column);
      rows[i] = row.copy(Fragment.fromArray(cells.map(entry => entry.cell)));
      rowStart += row.nodeSize;
    });
  }
  const next = table.copy(Fragment.fromArray(rows));
  const tr = state.tr.replaceWith(pos, pos + table.nodeSize, next);
  const moved = TableMap.get(next);
  const start = pos + 1;
  const first = axis === "row" ? to * moved.width : to;
  const last = axis === "row" ? first + moved.width - 1 : first + (moved.height - 1) * moved.width;
  tr.setSelection(CellSelection.create(tr.doc, start + moved.map[first], start + moved.map[last]));
  view.dispatch(closeHistory(tr).scrollIntoView());
  if (editor.isInitialized) view.focus();
}
