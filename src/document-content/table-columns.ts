import type { Node } from "@tiptap/pm/model";

export const TABLE_CELL_MIN_WIDTH = 1;

/** Column order includes each part of a merged cell, just as TableMap does. */
export function tableColumnWidths(node: Node): (number | null)[] {
  const widths: (number | null)[] = [];
  node.firstChild?.forEach((cell) => {
    for (let index = 0; index < cell.attrs.colspan; index++) {
      const width = cell.attrs.colwidth?.[index];
      widths.push(
        typeof width === "number" && Number.isFinite(width) && width > 0
          ? Math.max(TABLE_CELL_MIN_WIDTH, width)
          : null,
      );
    }
  });
  return widths;
}

/** Preserve explicit widths when they fit; share remaining room between automatic columns. */
export function fittedTableColumns(
  widths: readonly (number | null)[],
  available: number,
): number[] {
  const automatic = widths.filter((width) => width === null).length;
  const total = widths.reduce<number>((sum, width) => sum + (width ?? 0), 0);
  if (total + automatic * TABLE_CELL_MIN_WIDTH <= available) {
    const free = automatic ? (available - total) / automatic : 0;
    return widths.map((width) => width ?? free);
  }
  const fitted = widths.map((width) => width ?? TABLE_CELL_MIN_WIDTH);
  let remaining = available;
  const pending = new Set(widths.map((_, index) => index));
  while (pending.size) {
    const weight = Array.from(pending).reduce(
      (sum, index) => sum + fitted[index],
      0,
    );
    const scale = remaining / weight;
    const small = Array.from(pending).filter(
      (index) => fitted[index] * scale < TABLE_CELL_MIN_WIDTH,
    );
    if (!small.length) {
      for (const index of pending) fitted[index] *= scale;
      break;
    }
    for (const index of small) {
      fitted[index] = TABLE_CELL_MIN_WIDTH;
      remaining -= TABLE_CELL_MIN_WIDTH;
      pending.delete(index);
    }
  }
  return fitted;
}

export function tableWidthBudget(table: HTMLTableElement) {
  const wrapper = table.parentElement!;
  const style = getComputedStyle(wrapper);
  const insets =
    style.boxSizing === "border-box"
      ? parseFloat(style.paddingLeft) +
        parseFloat(style.paddingRight) +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.borderRightWidth)
      : 0;
  const available = parseFloat(style.width) - insets;
  // Chromium can expand a fixed-layout table past max-width to fit explicit
  // <col> widths. Apply the HXC limit before distributing the column budget.
  const limit = getComputedStyle(table).maxWidth;
  if (limit.endsWith("%")) return Math.min(available, available * parseFloat(limit) / 100);
  if (limit.endsWith("px")) return Math.min(available, parseFloat(limit));
  return available;
}

/** Preserve measured columns when a table is split or its body is absent. */
export function copyTableColumns(columns: Element, scale = 1): HTMLElement {
  const copy = columns.cloneNode(true) as HTMLElement;
  Array.from(columns.children).forEach((column, index) => {
    const style = (copy.children[index] as HTMLElement).style;
    style.width =
      style.minWidth =
      style.maxWidth =
        `${column.getBoundingClientRect().width / scale}px`;
  });
  return copy;
}
