import { Plugin, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { columnResizingPluginKey } from "@tiptap/pm/tables";
import { presentTableColumns } from "./view";

export function refreshTableColumns(view: EditorView) {
  if (view.isDestroyed || columnResizingPluginKey.getState(view.state)?.dragging) return;
  // Parent columns settle before nested containers are read.
  view.state.doc.descendants((node, pos) => {
    if (node.type.spec.tableRole !== "table") return;
    const wrapper = view.nodeDOM(pos) as HTMLElement;
    const table = wrapper.querySelector<HTMLTableElement>(":scope > table");
    if (table) presentTableColumns(table, node);
  });
}

/** One editor/view owns width refreshes, including nested tables and page-margin changes. */
class TableWidthPresentation {
  private observer: ResizeObserver;
  private frame?: number;

  constructor(view: EditorView) {
    // Writing column widths can change the height of the observed page. Never
    // do that inside delivery of the same frame's resize notifications.
    this.observer = new ResizeObserver(() => {
      if (this.frame !== undefined) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = undefined;
        refreshTableColumns(view);
      });
    });
    this.observer.observe(view.dom);
    refreshTableColumns(view);
  }

  update(view: EditorView, previous: EditorState) {
    if (previous.doc !== view.state.doc || columnResizingPluginKey.getState(previous)?.dragging)
      refreshTableColumns(view);
  }

  destroy() {
    this.observer.disconnect();
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
  }
}

export function chapterTablePresentation() {
  return new Plugin({ view: (view) => new TableWidthPresentation(view) });
}
