import type { Editor } from "@tiptap/core";
import { CellSelection, columnResizingPluginKey } from "@tiptap/pm/tables";
import { autoUpdate } from "@floating-ui/react";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ellipsis, EllipsisVertical, Plus } from "lucide-react";
import { useAppLanguage } from "@/hooks/use-app-language";
import { openContextMenu, useContextMenuStore } from "@/hooks/use-context-menu";
import { t } from "@/utils/lang";
import { tableActions } from "../context-menu/actions/table-action";
import { menuItems, tableHandleItems } from "../context-menu/menu-items";
import {
  activeTable, insertTablePart, selectTablePart, type ActiveTable, type TableAxis,
} from "../extensions/table/interaction";
import { tableGeometry, type TableGeometry, type Track } from "./table-geometry";

type Point = { x: number; y: number };
const trackAt = (tracks: Track[], coordinate: number) =>
  tracks.find(track => track.start <= coordinate && coordinate < track.end);

type Overlay = {
  pos: number;
  area: ActiveTable | null;
  geometry: TableGeometry;
  pointer: Point | null;
};

function useTableOverlay(editor: Editor) {
  const root = useRef<HTMLDivElement>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  useLayoutEffect(() => {
    const host = root.current!;
    const dom = editor.view.dom;
    let hover: HTMLTableElement | null = null;
    let point: Point | null = null;
    let measured: TableGeometry | null = null;
    let observed: HTMLTableElement | null = null;
    let stop: (() => void) | undefined;
    let frame = 0;
    let dismissed = false;
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    function update() {
      frame = 0;
      if (editor.isDestroyed) return;
      const { state, view } = editor;
      const area = activeTable(state);
      const resizing = columnResizingPluginKey.getState(state)?.dragging;
      const selected = area ? view.nodeDOM(area.pos) as HTMLElement | null : null;
      const current = selected?.querySelector<HTMLTableElement>(":scope > table");
      if (hover && !dom.contains(hover)) hover = null;
      const table = !editor.isEditable || resizing || dismissed
        ? null : hover ?? current ?? null;
      if (table !== observed) {
        stop?.();
        observed = table;
        stop = table ? autoUpdate(table, host, schedule) : undefined;
      }
      measured = null;
      if (!table?.tBodies[0]) return setOverlay(null);
      const pos = table === current && area ? area.pos : view.posAtDOM(table.tBodies[0], 0) - 1;
      const geometry = pos >= 0 ? tableGeometry(editor, pos, table) : null;
      measured = geometry;
      setOverlay(geometry ? { geometry, pos, pointer: point, area: area?.pos === pos ? area : null } : null);
    }
    const pointer = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || host.contains(event.target) || event.buttons ||
          useContextMenuStore.getState().visible) return;
      const table = event.target.closest<HTMLTableElement>("table.chapter-table");
      const next = table && dom.contains(table) ? table : null;
      if (!next && !hover) return;
      // Preserve the inner table while crossing the gap to its handles.
      if (hover && (!next || (next !== hover && next.contains(hover)))) {
        const box = hover.getBoundingClientRect();
        if (event.clientX >= box.left - 20 && event.clientX <= box.right + 20 &&
            event.clientY >= box.top - 18 && event.clientY <= box.bottom + 18) return;
      }
      // Moving inside the same row and column requires no layout reads.
      if (next === hover && measured && point &&
          trackAt(measured.rows, event.clientY) === trackAt(measured.rows, point.y) &&
          trackAt(measured.columns, event.clientX) === trackAt(measured.columns, point.x)) {
        point = { x: event.clientX, y: event.clientY };
        return;
      }
      hover = next;
      point = next ? { x: event.clientX, y: event.clientY } : null;
      if (next) dismissed = false;
      schedule();
    };
    const outside = (event: Event) => {
      if (!(event.target instanceof Element) ||
          event.target.closest("[data-table-controls],[data-editor-context-menu]")) return;
      dismissed = !dom.contains(event.target);
      hover = null;
      point = null;
      schedule();
    };
    const change = () => {
      dismissed = false;
      hover = null;
      point = null;
      schedule();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.shiftKey && event.key === "F10" && editor.isEditable &&
          dom.contains(document.activeElement) && !event.defaultPrevented) {
        const area = activeTable(editor.state);
        if (!area) return;
        const cell = editor.view.nodeDOM(area.cell) as HTMLElement;
        const box = cell.getBoundingClientRect();
        event.preventDefault();
        openContextMenu(box.left, box.bottom, menuItems(tableActions(editor, area)), cell);
        return;
      }
      if (event.key === "Escape" && !event.defaultPrevented && !event.isComposing &&
          !columnResizingPluginKey.getState(editor.state)?.dragging) {
        dismissed = true;
        hover = null;
        point = null;
        schedule();
        if (host.contains(document.activeElement)) editor.view.focus();
      }
    };
    document.addEventListener("pointermove", pointer);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", keyboard);
    editor.on("selectionUpdate", change);
    editor.on("transaction", schedule);
    schedule();
    return () => {
      stop?.();
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", pointer);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", keyboard);
      editor.off("selectionUpdate", change);
      editor.off("transaction", schedule);
    };
  }, [editor]);
  return { root, overlay };
}

function TableEdges({ editor, overlay }: { editor: Editor; overlay: Overlay }) {
  const { geometry: g, pos, area, pointer } = overlay;
  const selection = editor.state.selection;
  const structural = selection instanceof CellSelection;
  const menuOpen = useContextMenuStore(state => state.visible);
  const selectedRows = area ? g.rows.filter(row => row.index >= area.top && row.index < area.bottom) : [];
  const selectedColumns = area ? g.columns.filter(col => col.index >= area.left && col.index < area.right) : [];
  const row = pointer ? trackAt(g.rows, pointer.y) : selectedRows[0];
  const column = pointer ? trackAt(g.columns, pointer.x) : selectedColumns[0];
  const firstRow = g.rows[0];
  const lastRow = g.rows[g.rows.length - 1];
  const showSelection = area && selectedRows.length && selectedColumns.length && (structural || selection.empty);

  const grip = (axis: TableAxis, track: Track | undefined) => {
    if (!track) return null;
    const vertical = axis === "row";
    const length = track.end - track.start;
    const { index } = track;
    if (length < 10) return null;
    const label = t(vertical ? "editor.tableTools.rowGrip" : "editor.tableTools.colGrip", { number: index + 1 });
    const pressed = !!area && structural && (vertical
      ? selection.isRowSelection() && index >= area.top && index < area.bottom
      : selection.isColSelection() && index >= area.left && index < area.right);
    if (menuOpen && !pressed) return null;
    return (
      <button type="button" data-table-grip={axis} data-index={index}
        aria-label={label} title={label} aria-pressed={pressed} aria-haspopup="menu"
        style={vertical
          ? { left: g.box.left - 16, top: track.start, height: length }
          : { top: firstRow.start - 12, left: track.start, width: length }}
        onClick={event => {
          const box = event.currentTarget.getBoundingClientRect();
          selectTablePart(editor, pos, axis, index);
          const selected = activeTable(editor.state);
          if (!selected) return;
          openContextMenu(box.left, box.bottom + 5,
            tableHandleItems(tableActions(editor, selected), axis), event.currentTarget);
        }}>
        {vertical ? <EllipsisVertical size={13} /> : <Ellipsis size={13} />}
      </button>
    );
  };

  const extend = (axis: TableAxis) => {
    const row = axis === "row";
    const index = row ? g.rowCount : g.columnCount;
    if (menuOpen || (row ? g.box.bottom + 16 > g.bottom : g.box.right + 16 > g.right)) return null;
    const label = t(row ? "editor.tableTools.addRow" : "editor.tableTools.addCol", { number: index + 1 });
    return (
      <button type="button" data-insert={axis} data-index={index} title={label} aria-label={label}
        style={row ? { top: g.box.bottom + 4, left: g.box.left, width: g.box.width }
          : { top: firstRow.start, left: g.box.right + 4, height: lastRow.end - firstRow.start }}
        onClick={() => insertTablePart(editor, pos, axis, index)}>
        <Plus size={10} strokeWidth={3} />
      </button>
    );
  };

  return (
    <>
      {grip("row", row)}
      {grip("column", column)}
      {extend("row")}
      {extend("column")}
      {!!showSelection && area && (
        <SelectionFrame editor={editor} area={area} rows={selectedRows} columns={selectedColumns}
          menuOpen={menuOpen} />
      )}
    </>
  );
}

function SelectionFrame({ editor, area, rows, columns, menuOpen }: {
  editor: Editor; area: ActiveTable; rows: Track[]; columns: Track[]; menuOpen: boolean;
}) {
  const start = columns[0].start;
  const end = columns[columns.length - 1].end;
  // Page gaps must never be highlighted as selected table content.
  const segments: { top: number; bottom: number }[] = [];
  for (const row of rows) {
    const last = segments[segments.length - 1];
    if (last && row.start <= last.bottom + 1) last.bottom = row.end;
    else segments.push({ top: row.start, bottom: row.end });
  }
  const { bottom } = segments[0];
  return (
    <>
      {segments.map(segment => (
        <div key={segment.top} data-table-selection
          data-structural={editor.state.selection instanceof CellSelection}
          style={{ top: segment.top, left: start, width: end - start, height: segment.bottom - segment.top }} />
      ))}
      {!menuOpen && (
        <button type="button" data-table-options aria-haspopup="menu"
          aria-label={t("editor.inline.table_tools")} title={t("editor.inline.table_tools")}
          style={{ top: bottom, left: end }}
          onClick={event => {
            const box = event.currentTarget.getBoundingClientRect();
            openContextMenu(box.left, box.bottom + 3,
              tableHandleItems(tableActions(editor, area)), event.currentTarget);
          }}>
          <EllipsisVertical size={13} />
        </button>
      )}
    </>
  );
}

export function TableMenu({ editor }: { editor: Editor }) {
  useAppLanguage();
  const { root, overlay } = useTableOverlay(editor);
  return createPortal(
    <div ref={root} data-editor-ui data-table-controls className="writing-context"
      onMouseDown={event => event.preventDefault()}>
      {overlay && <TableEdges editor={editor} overlay={overlay} />}
    </div>,
    document.body,
  );
}
