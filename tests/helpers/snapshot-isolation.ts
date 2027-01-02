import type { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { chapterSnapshotSource } from "@/editor/chapter/snapshot-source";
import { LayoutSnapshot } from "@/pagination-engine/measurement/layout-snapshot";
import { measureEditor } from "@/pagination-engine/measurement/measure-chapter";
import { FlowCache } from "@/pagination-engine/flow/flow-cache";
import { applyPageGeometry, DEFAULT_PAGINATION } from "@/pagination-engine/options";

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
    // A composition can contain unrelated text, adjacent controls and opaque
    // atom views. Only authored text may be resolved through posAtDOM.
    const shell = document.createElement("section");
    shell.innerHTML = '<header>Generated</header><div><div contenteditable="false">' +
      '<p>abc<span data-editor-ui>control</span><i data-editor-page-break>gap</i>' +
      '<span contenteditable="false"><b>atom</b></span><em>defghi</em></p></div></div>';
    page.append(shell);
    const body = shell.querySelector("div")!;
    const dom = body.firstElementChild as HTMLElement;
    const isolated = new LayoutSnapshot({
      dom,
      state: { doc: source },
      nodeDOM: () => null,
      posAtDOM(node) {
        if (node.textContent === "abc") return 1;
        if (node.textContent === "defghi") return 5;
        throw Error("Non-source text mapped into editor content");
      },
    }, DEFAULT_PAGINATION, {
      element: shell, body, definition: {},
      blocks: new Map([["header", shell.querySelector("header")!]]),
    });
    try {
      isolated.spacer(7, 25);
      isolated.spacer(2, 30);
      if (isolated.runs.map(run => run.from).join(",") !== "1,2,5,7" ||
          isolated.root.querySelectorAll("[data-editor-page-break]").length !== 2 ||
          isolated.root.querySelector("[data-editor-ui]") ||
          isolated.generated.get("header")?.textContent !== "Generated" ||
          isolated.point(8)?.node.data !== "fghi")
        throw Error("Lost source positions while copying the layout surface");
    } finally {
      isolated.destroy();
      shell.remove();
    }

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
