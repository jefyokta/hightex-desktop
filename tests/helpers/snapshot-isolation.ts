import type { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { chapterSnapshotSource } from "@/editor/chapter/snapshot-source";
import { LayoutSnapshot } from "@/editor/pagination/measurement/layout-snapshot";
import { measureEditor } from "@/editor/pagination/measurement/measure-chapter";
import { FlowCache } from "@/editor/pagination/flow/flow-cache";
import { applyPageGeometry, DEFAULT_PAGINATION } from "@/editor/pagination/options";

/** Page effects and cancelled measurements must stay inside their own snapshot. */
export async function snapshotIsolation(schema: Schema) {
  const page = document.createElement("div");
  page.className = "page ch";
  page.dataset.paginationSurface = "";
  page.style.cssText = "position:absolute;left:-100000px;top:0";
  applyPageGeometry(page, DEFAULT_PAGINATION);
  const content = Array.from({ length: 80 }, (_, index) => ({
    type: "paragraph",
    content: [{ type: "text", text: "Paragraf " + index + ". " + "Pengukuran isi bab. ".repeat(8) }],
  }));
  const source = chapterSnapshotSource(schema, content, "fixture.snapshot");
  const view = new EditorView(page, {
    state: EditorState.create({ doc: source }),
    editable: () => false,
    attributes: { class: "tiptap", "data-editor-pagination": "true" },
  });
  document.body.append(page);
  const hosts = document.querySelectorAll("[data-pagination-measure]").length;
  try {
    const initial = new LayoutSnapshot(view);
    const position = initial.runs[40].from;
    initial.destroy();

    view.updateState(view.state.apply(view.state.tr.insertText("Tambahan. ", position)));
    const edited = new LayoutSnapshot(view);
    const matches = edited.runs.length === content.length && edited.runs.every(({ from, node }) =>
      view.state.doc.textBetween(from, from + node.length) === node.data
    ) && edited.runs[40].node.data.startsWith("Tambahan. ");

    edited.spacer(edited.runs[0].from + 3, 100);
    edited.margin(edited.runs[2].from - 1, 50);
    view.dom.children[2].setAttribute("data-variant", "changed");
    const next = new LayoutSnapshot(view);
    const independent = next.root.children[3] !== edited.root.children[3] &&
      !edited.root.children[2].hasAttribute("data-variant") &&
      next.root.children[2].getAttribute("data-variant") === "changed";
    edited.destroy();
    const effectsCleared = next.root.isConnected &&
      !next.root.querySelector("[id], [data-editor-page-break], .editor-pagination-block");
    next.destroy();
    view.dom.children[2].removeAttribute("data-variant");
    const before = view.dom.outerHTML;
    const controller = new AbortController();
    const cache = new FlowCache();
    const pending = measureEditor(view, cache, controller.signal);
    controller.abort();
    const cancellation = await pending.catch(error => error);
    const cancelled = cancellation === controller.signal.reason &&
      document.querySelectorAll("[data-pagination-measure]").length === hosts;

    const signal = AbortSignal.timeout(5000);
    const measure = () => measureEditor(view, cache, signal);
    const first = await measure();
    const repeated = await measure();
    const cold = await measureEditor(view, new FlowCache(), signal);
    const stable = !!first && JSON.stringify(first) === JSON.stringify(repeated) &&
      JSON.stringify(first) === JSON.stringify(cold);
    const unchanged = view.dom.outerHTML === before;
    const cleared = document.querySelectorAll("[data-pagination-measure]").length === hosts;
    return { matches, effectsCleared, independent, cancelled, stable, unchanged, cleared };
  } finally {
    view.destroy();
    page.remove();
  }
}
