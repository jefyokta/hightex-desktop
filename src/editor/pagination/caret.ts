import type { EditorEvents } from "@tiptap/core";
import { isHistoryTransaction } from "@tiptap/pm/history";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { CaretViewport } from "./caret-viewport";
import { paginationKey } from "./state";

/** Follow a focused edit only until the user takes control of the viewport. */
export class PaginationCaret {
  private pending?: { state: EditorState; top: number };
  private viewport?: CaretViewport;
  private readonly events = ["wheel", "touchstart", "pointerdown"] as const;

  constructor(private readonly view: EditorView) {}

  beforeEdit = ({ transaction, nextState }: EditorEvents["beforeTransaction"]) => {
    if (!transaction.docChanged || nextState === this.view.state || !this.active())
      return;
    const { selection } = nextState;
    if (!(selection instanceof TextSelection) || !selection.empty) return;
    const layout = paginationKey.getState(this.view.state);
    if (!layout?.displayedSection) return;

    // Paste and history can replace several pages. A deletion or split at the
    // very start of a page can also drop its spacer in the provisional layout.
    if (!transaction.getMeta("paste") && !isHistoryTransaction(transaction)) {
      const { head } = this.view.state.selection;
      const mapped = transaction.mapping.mapResult(head);
      const split = selection.head > head && selection.$head.parentOffset === 0;
      if (mapped.pos !== selection.head || (!mapped.deletedBefore && !split)) return;
      const atBoundary = layout.decorations
        .find(head - 1, head, spec => spec.paginationBreak)
        .some(gap => gap.from === gap.to ? gap.from === head : gap.from + 1 === head);
      if (!atBoundary) return;
    }
    const top = this.observe()?.visibleTop();
    if (top !== undefined) this.pending = { state: nextState, top };
  };

  track() {
    if (!this.active()) return this.clear();
    const viewport = this.observe();
    const pending = this.pending;
    this.pending = undefined;
    if (!viewport) return;
    const top = pending?.state === this.view.state ? pending.top : undefined;
    if (top !== undefined) viewport.align(top);
    // ProseMirror scrolls the selection into view after updating plugin views.
    queueMicrotask(() => {
      if (this.viewport === viewport) viewport.remember(top);
    });
  }

  resourceChanged() {
    if (!this.active()) return;
    const layout = paginationKey.getState(this.view.state);
    if (!layout?.result || layout.pending || this.viewport) return;
    const viewport = this.observe();
    if (!viewport) return;
    const top = viewport.visibleTop();
    if (top === undefined) this.clear();
    else viewport.remember(top);
  }

  fontsReady() {
    const viewport = this.viewport;
    if (!viewport || !this.active()) return;
    const top = viewport.target();
    if (top === undefined) return this.clear();
    viewport.align(top);
    viewport.remember(top);
  }

  private observe() {
    if (this.viewport) return this.viewport;
    const port = this.view.dom.closest<HTMLElement>("#main-scroll");
    if (!port) return;
    this.viewport = new CaretViewport(this.view, port);
    for (const event of this.events)
      port.addEventListener(event, this.clear, { passive: true });
    port.addEventListener("scroll", this.scrolled, { passive: true });
    this.view.dom.addEventListener("blur", this.clear);
    return this.viewport;
  }

  private scrolled = () => {
    if (this.viewport?.userScrolled()) this.clear();
  };

  clear = () => {
    this.pending = undefined;
    if (!this.viewport) return;
    for (const event of this.events)
      this.viewport.port.removeEventListener(event, this.clear);
    this.viewport.port.removeEventListener("scroll", this.scrolled);
    this.view.dom.removeEventListener("blur", this.clear);
    this.viewport = undefined;
  };

  /** Capture after normal wrapping, immediately before publishing decorations. */
  capture() {
    const { viewport } = this;
    this.clear();
    if (!viewport || !this.active() || !viewport.port.contains(this.view.dom)) return;
    const { selection, doc } = this.view.state;
    const top = viewport.target();
    if (top === undefined) return;

    return () => {
      if (
        !this.active() ||
        !viewport.port.contains(this.view.dom) ||
        doc !== this.view.state.doc ||
        !selection.eq(this.view.state.selection)
      )
        return;
      viewport.align(top);
    };
  }

  private active() {
    if (this.view.isDestroyed) return false;
    const { selection } = this.view.state;
    return (
      this.view.editable &&
      !this.view.composing &&
      this.view.hasFocus() &&
      selection instanceof TextSelection &&
      selection.empty
    );
  }
}
