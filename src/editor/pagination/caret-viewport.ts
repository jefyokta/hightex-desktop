import type { EditorView } from "@tiptap/pm/view";
import { paginationReport } from "./report-error";

/** Geometry in viewport CSS pixels, including the editor canvas zoom. */
export class CaretViewport {
  private offset?: number;
  private anchor?: { top: number; documentY: number };

  constructor(
    private readonly view: EditorView,
    readonly port: HTMLElement,
  ) {}

  visibleTop() {
    const caret = this.coordinates();
    if (!caret) return;
    const bounds = this.port.getBoundingClientRect();
    const toolbar = this.port.querySelector(".writing-tools")?.getBoundingClientRect();
    if (caret.bottom > (toolbar?.bottom ?? bounds.top) && caret.top < bounds.bottom)
      return caret.top;
  }

  align(top: number) {
    const caret = this.coordinates();
    if (caret && caret.top !== top)
      this.port.scrollBy({ top: caret.top - top, behavior: "instant" });
  }

  remember(top?: number) {
    const caret = top === undefined ? undefined : this.coordinates();
    this.offset = this.port.scrollTop;
    this.anchor = top !== undefined && caret
      ? { top, documentY: caret.top + this.offset }
      : undefined;
  }

  /** The browser may move both the caret and scroll offset as assets resize. */
  userScrolled() {
    if (this.offset === undefined || this.offset === this.port.scrollTop) return false;
    if (!this.anchor) return true;
    const caret = this.coordinates();
    if (!caret) return true;
    const documentY = caret.top + this.port.scrollTop;
    if (documentY === this.anchor.documentY) return true;
    this.anchor.documentY = documentY;
    this.offset = this.port.scrollTop;
    return false;
  }

  target() {
    if (this.userScrolled()) return;
    return this.anchor?.top ?? this.visibleTop();
  }

  private coordinates() {
    const position = this.view.state.selection.head;
    try {
      return this.view.coordsAtPos(position);
    } catch (error) {
      // A missing caret rectangle must not invalidate a compiled chapter.
      const report = paginationReport(error, `Editor pagination caret at ${position}`);
      if (report) window.reportError(report);
    }
  }
}
