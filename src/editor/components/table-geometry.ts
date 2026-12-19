import type { Editor } from "@tiptap/core";
import { TableMap } from "@tiptap/pm/tables";

export type Track = { index: number; start: number; end: number };

/** Use only source rows. Continuation headers and captions live outside view.dom. */
export function tableGeometry(editor: Editor, pos: number, table: HTMLTableElement) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || node.type.spec.tableRole !== "table" || !table.isConnected) return null;
  const map = TableMap.get(node);
  const box = table.getBoundingClientRect();
  const viewport = table.closest("#main-scroll")?.getBoundingClientRect();
  const toolbar = document.querySelector(".writing-tools")?.getBoundingClientRect();
  const top = Math.max(0, viewport?.top ?? 0, toolbar?.bottom ?? 0);
  const bottom = Math.min(innerHeight, viewport?.bottom ?? innerHeight);
  const left = Math.max(0, viewport?.left ?? 0);
  const right = Math.min(innerWidth, viewport?.right ?? innerWidth);
  if (!box.width || box.bottom <= top || box.top >= bottom ||
      box.right <= left || box.left >= right) return null;

  const rows: Track[] = [];
  const boundaries = Array.from(table.closest(".page")?.querySelectorAll<HTMLElement>(
    ".editor-pagination-sheets > .editor-pagination-boundary",
  ) ?? [], el => el.getBoundingClientRect()).filter(r => r.bottom > top && r.top < bottom);
  const source = table.rows;
  let low = 0;
  let high = source.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (source[mid].getBoundingClientRect().bottom <= top) low = mid + 1;
    else high = mid;
  }
  for (let index = low; index < Math.min(source.length, map.height); index++) {
    const rect = source[index].getBoundingClientRect();
    if (rect.top >= bottom) break;
    let start = Math.max(top, rect.top);
    let end = Math.min(bottom, rect.bottom);
    // A row can span a page break. Anchor its handle to a visible paper segment.
    for (const gap of boundaries) {
      if (gap.top >= end || gap.bottom <= start) continue;
      if (gap.top - start > end - gap.bottom) end = gap.top;
      else start = gap.bottom;
    }
    if (end > start) rows.push({ index, start, end });
  }
  const columns: Track[] = [];
  table.querySelectorAll(":scope > colgroup > col").forEach((column, index) => {
    const rect = column.getBoundingClientRect();
    if (rect.right > left && rect.left < right)
      columns.push({ index, start: rect.left, end: rect.right });
  });
  if (!rows.length || !columns.length) return null;
  return {
    rows, columns, left, right, top, bottom, box,
    rowCount: map.height, columnCount: map.width,
  };
}

export type TableGeometry = NonNullable<ReturnType<typeof tableGeometry>>;
