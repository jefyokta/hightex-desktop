import type { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { FlowCache } from "@/editor/pagination/flow/flow-cache";
import { measureEditor } from "@/editor/pagination/measurement/measure-chapter";
import { applyPageGeometry, DEFAULT_PAGINATION } from "@/editor/pagination/options";

/** Put two words just inside the line width, then change one input at a time. */
export async function lineCachePrecision(schema: Schema) {
  const page = document.createElement("div");
  page.className = "page ch";
  page.style.cssText = "position:absolute;left:-100000px;top:0";
  applyPageGeometry(page, DEFAULT_PAGINATION);
  const pair = "alpha alpha";
  const text = Array(40).fill(pair).join(" ");
  const paragraph = schema.node("paragraph", null, schema.text(text));
  const view = new EditorView(page, {
    state: EditorState.create({ doc: schema.node("doc", null, paragraph) }),
    editable: () => false,
    attributes: { class: "tiptap", "data-editor-pagination": "true" },
  });
  document.body.append(page);
  try {
    const element = view.nodeDOM(0) as HTMLElement;
    element.style.cssText = [
      "box-sizing:border-box", "font:16px/35px monospace", "white-space:normal",
      "text-indent:0", "text-align:left", "padding:0", "margin:0",
    ].join(";");
    const range = document.createRange();
    range.setStart(element.firstChild!, 0);
    range.setEnd(element.firstChild!, pair.length);
    const threshold = range.getBoundingClientRect().width;
    const base = `${element.style.cssText} width:${threshold + 0.125}px;`;
    const signal = AbortSignal.timeout(5000);
    const measure = async (cache: FlowCache) => {
      const plan = await measureEditor(view, cache, signal);
      if (!plan) throw Error("Line cache fixture lost its measuring surface");
      return plan;
    };
    const reports = [];
    for (const [name, change] of [
      ["fractional width", `width:${threshold - 0.125}px`],
      ["letter spacing", "letter-spacing:0.25px"],
      ["word spacing", "word-spacing:1px"],
      ["horizontal padding", "padding-left:1px"],
    ]) {
      const cache = new FlowCache();
      element.style.cssText = base;
      const baseline = await measure(cache);
      const initialMeasurements = cache.measured;
      const before = element.getBoundingClientRect().width;
      element.style.cssText = base + change;
      const widthDelta = element.getBoundingClientRect().width - before;
      const warm = await measure(cache);
      const measured = cache.measured - initialMeasurements;
      const cold = await measure(new FlowCache());
      const hits = cache.reused;
      const repeated = await measure(cache);
      reports.push({
        name, widthDelta, baseline, warm, cold, repeated,
        measured, reused: cache.reused - hits,
      });
    }
    return reports;
  } finally {
    view.destroy();
    page.remove();
  }
}
