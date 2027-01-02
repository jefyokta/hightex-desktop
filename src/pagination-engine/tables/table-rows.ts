import type { LayoutSnapshot } from "../measurement/layout-snapshot";
import type { PageLayout } from "../flow/page-planner";
import type { TableBreakChange } from "./table-breaks";
import type { TableSource, PaginationTableRow } from "./table-source";

/** Own frozen heights and their final recorded effects for one table. */
export class TableRows {
  private lockAll = false;
  readonly effects = new Map<number, NonNullable<PageLayout["rows"]>[number]>();
  constructor(
    private readonly snapshot: LayoutSnapshot,
    private readonly source: Pick<TableSource, "table" | "rows" | "cells">,
    private readonly depth: number,
  ) {}

  // A spanning cell, nested grid or imposed table height can redistribute
  // growth across rows. Keep those rows fixed before moving any content.
  private needsRowLocks() {
    const { cells, table } = this.source;
    if (this.depth > 0) return true;
    if (cells.some((cell) => cell.end > cell.row + 1 || cell.nested.length > 0)) return true;

    // Typed OM preserves "auto". getComputedStyle would return a used pixel height.
    const style = table.computedStyleMap?.();
    if (style?.get("height")?.toString() !== "auto") return true;
    const minimum = style?.get("min-height")?.toString();
    return minimum !== "auto" && minimum !== "0px";
  }

  private lock(row: PaginationTableRow) {
    row.element.style.setProperty("--editor-row-height", `${row.height}px`);
    row.element.classList.add("editor-pagination-row");
  }

  freeze() {
    if (this.effects.size) return;
    this.lockAll = this.needsRowLocks();
    // A height write can redistribute spanning cells. Read the entire grid
    // first, and never measure grids that fit on their opening page.
    for (const row of this.source.rows)
      row.height = row.element.getBoundingClientRect().height;
    for (const row of this.source.rows) {
      if (this.lockAll) this.lock(row);
      this.effects.set(row.from, {
        from: row.from,
        to: row.from + row.node.nodeSize,
        height: row.height,
      });
    }
  }

  refresh() {
    const heights = this.source.rows.map(row => row.element.getBoundingClientRect().height);
    this.source.rows.forEach((row, index) => {
      if (row.height === heights[index]) return;
      row.height = heights[index];
      this.effects.get(row.from)!.height = row.height;
      this.lock(row);
    });
  }

  grow(row: PaginationTableRow, changes: TableBreakChange[]): boolean {
    let growth = 0;
    for (const { cell } of changes) {
      const element = this.snapshot.elements.get(cell.from)!;
      const box = element.getBoundingClientRect();
      let contentBottom = box.top;
      for (const child of element.children) {
        const bounds = child.getBoundingClientRect();
        contentBottom = Math.max(
          contentBottom,
          bounds.bottom +
            (parseFloat(getComputedStyle(child).marginBottom) || 0),
        );
      }
      const required =
        contentBottom -
        box.top +
        (parseFloat(getComputedStyle(element).paddingBottom) || 0);
      let available = 0;
      for (let i = cell.row; i < cell.end; i++)
        available += this.source.rows[i].height;
      growth = Math.max(growth, required - available);
    }
    if (growth > 0) {
      row.height += growth;
      // Independent auto-height rows often grew with the inserted spacer.
      // Publishing the height is still required, forcing a second layout isn't.
      if (this.lockAll || row.element.getBoundingClientRect().height < row.height)
        this.lock(row);
      this.effects.get(row.from)!.height = row.height;
      return true;
    }
    return false;
  }
}
