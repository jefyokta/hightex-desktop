import { applyPageGeometry, type PaginationGeometry } from "@/pagination-engine/options";
import {
  paginationFurniture,
  paginationPageNumber,
} from "@/pagination-engine/presentation/decorations";
import { formatPageNumber } from "@/utils/page-number";
import type { PaginationState } from "./state";

/** Own page chrome and its styles; source content belongs to ProseMirror. */
export class PaginationSurface {
  private page: HTMLElement | null;
  private sheets = document.createElement("div");
  private chromeSignature = "";
  private labels?: string[];

  constructor(private readonly editor: HTMLElement) {
    this.page = editor.closest<HTMLElement>(".page");
    this.sheets.className = "editor-pagination-sheets";
    this.sheets.inert = true;
    this.sheets.setAttribute("aria-hidden", "true");
  }

  update(
    state: Pick<
      PaginationState,
      "enabled" | "layout" | "options" | "numbering" | "displayedSection"
    >,
    geometry: PaginationGeometry,
  ) {
    const active = state.enabled && (!state.layout.error || !!state.displayedSection);
    this.sheets.toggleAttribute("data-pagination-stale", !!state.layout.error);
    this.page ??= this.editor.closest<HTMLElement>(".page");
    this.page?.toggleAttribute("data-paginated-editor", active);
    this.page?.toggleAttribute("data-pagination-surface", active);
    if (active && this.page) {
      applyPageGeometry(this.page, geometry);
      this.page.style.setProperty(
        "--editor-page-height",
        `${geometry.height}px`,
      );
      this.page.style.setProperty("--editor-page-gap", `${geometry.gap}px`);
      this.page.style.setProperty(
        "--editor-page-count",
        String(state.layout.pages),
      );
      if (!this.sheets.isConnected) this.page.append(this.sheets);
      const group = this.page.classList.contains("static-chapter")
        ? "introduction"
        : this.page.classList.contains("attachment-chapter")
          ? "appendix"
          : "chapters";
      const documentNumbering = state.options.documentNumbering !== false;
      const chromeSignature = JSON.stringify([
        state.layout.pages,
        state.layout.furniture,
        geometry,
        group,
        documentNumbering,
      ]);
      const rebuild = chromeSignature !== this.chromeSignature;
      if (rebuild) {
        this.chromeSignature = chromeSignature;
        this.sheets.replaceChildren();
        for (let index = 0; index < state.layout.pages; index++) {
          const sheet = document.createElement("div");
          sheet.className = "editor-pagination-sheet";
          const top = index * geometry.stride;
          sheet.style.top = `${top}px`;
          this.sheets.append(sheet);
          if (index < state.layout.pages - 1) {
            const boundary = document.createElement("div");
            boundary.className = "editor-pagination-boundary";
            boundary.style.top = `${top + geometry.height - geometry.margins.bottom}px`;
            this.sheets.append(boundary);
          }
        }
        this.sheets.append(paginationFurniture(state.layout.furniture ?? []));
      }
      const labels = documentNumbering ? state.numbering?.labels : undefined;
      if (rebuild || labels !== this.labels) {
        this.labels = labels;
        this.updateNumbers(geometry, group, documentNumbering);
      }
    } else {
      this.sheets.remove();
      this.chromeSignature = "";
      this.labels = undefined;
      this.clearPageStyle();
    }
  }

  /** A numbering refresh must not replace the sheets or repeated table headers. */
  private updateNumbers(
    geometry: PaginationGeometry,
    group: keyof PaginationGeometry["pageNumbers"],
    documentNumbering: boolean,
  ) {
    this.sheets.querySelectorAll(".editor-pagination-number").forEach((node) => node.remove());
    if (geometry.pageNumberVisible === false) return;
    const position = geometry.pageNumber ?? geometry.pageNumbers[group];
    const format =
      geometry.pageNumberFormat ??
      (group === "introduction" ? "roman-lower" : "decimal");
    const pages = this.sheets.querySelectorAll(".editor-pagination-sheet");
    pages.forEach((sheet, index) => {
      const label = documentNumbering
        ? this.labels?.[index]
        : formatPageNumber(index + 1, format);
      if (label)
        sheet.after(paginationPageNumber(label, geometry, index * geometry.stride, position));
    });
  }

  private clearPageStyle() {
    for (const key of ["height", "gap", "count"])
      this.page?.style.removeProperty(`--editor-page-${key}`);
    for (const side of ["top", "right", "bottom", "left"])
      this.page?.style.removeProperty(`--editor-margin-${side}`);
    this.page?.style.removeProperty("--editor-content-width");
  }

  destroy() {
    this.sheets.remove();
    this.page?.removeAttribute("data-paginated-editor");
    this.page?.removeAttribute("data-pagination-surface");
    this.clearPageStyle();
  }
}
