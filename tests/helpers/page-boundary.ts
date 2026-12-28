import type { Schema } from "@tiptap/pm/model";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import { ReadOnlyChapter } from "@/editor/chapter/read-only-chapter";
import { FlowCache } from "@/pagination-engine/flow/flow-cache";
import { measureEditor } from "@/pagination-engine/measurement/measure-chapter";
import { applyPageGeometry, DEFAULT_PAGINATION } from "@/pagination-engine/options";

/** Move the page edge across the same last line, keeping the source fixed. */
export async function pageBoundaryCases(schema: Schema, model: DocumentRenderModel) {
  const style = document.createElement("style");
  style.textContent = `
    .page.boundary-probe :is(p, table, tr, td, th) {
      margin: 0;
      padding: 0 !important;
      border: none !important;
      border-spacing: 0;
      font: 16px/24px monospace !important;
    }
    .page.boundary-probe.ruled table { border-bottom: 1px solid !important }
    .page.boundary-probe td:has(table) { padding-top: 1px !important }
  `;
  document.head.append(style);
  const reports = [];
  const signal = AbortSignal.timeout(8000);
  try {
    const paragraphs = Array.from({ length: 6 }, (_, index) => ({
      type: "paragraph",
      content: [{ type: "text", text: "Line " + index }],
    }));
    const table = {
      type: "table",
      content: paragraphs.map((paragraph, index) => ({
        type: "tableRow",
        content: [{ type: index ? "tableCell" : "tableHeader", content: [paragraph] }],
      })),
    };
    const short = {
      type: "paragraph",
      content: [
        { type: "text", text: "First" }, { type: "hardBreak" },
        { type: "text", text: "Second" }, { type: "hardBreak" },
        { type: "text", text: "Third" },
      ],
    };
    const shortTable = {
      ...table,
      content: [
        ...table.content.slice(0, -1),
        { type: "tableRow", content: [{ type: "tableCell", content: [short] }] },
      ],
    };
    // The last row's child starts in the page gap and fits entirely inside it.
    const nested = {
      ...table,
      content: [
        ...table.content.slice(0, -1),
        {
          type: "tableRow",
          content: [{
            type: "tableCell",
            content: [{ type: "table", content: table.content.slice(-1) }],
          }],
        },
      ],
    };
    const edges = [-0.25, 0, 1 / 64, 0.25, 0.5, 0.75];
    for (const [kind, content, offsets] of [
      ["paragraph", paragraphs, edges],
      ["table", [table], edges],
      ["ruled", [table], edges],
      ["nested", [nested], [24.25]],
      ["short-body", [...paragraphs.slice(0, -1), short], [24]],
      ["short-cell", [shortTable], [24]],
    ] as const) {
      const source = schema.nodeFromJSON({ type: "doc", content });
      for (const delta of offsets) {
        const page = document.createElement("div");
        page.className = "page boundary-probe " + kind;
        page.dataset.paginationSurface = "";
        page.style.cssText = "position:absolute;left:-100000px;top:0";
        const geometry = {
          ...DEFAULT_PAGINATION, height: 240, stride: 264, contentHeight: 192,
          margins: { ...DEFAULT_PAGINATION.margins, top: 24, bottom: 24 },
        };
        applyPageGeometry(page, geometry);
        document.body.append(page);
        let chapter: ReadOnlyChapter | undefined;
        try {
          chapter = new ReadOnlyChapter(page, source, model);
          const root = chapter.view.dom;
          const last = () => {
            const paragraphs = root.querySelectorAll("p");
            return paragraphs[paragraphs.length - 1].getBoundingClientRect();
          };
          const origin = page.getBoundingClientRect().top + geometry.margins.top;
          geometry.contentHeight = last().bottom - origin - delta;
          geometry.margins.bottom = geometry.height - geometry.margins.top - geometry.contentHeight;
          applyPageGeometry(page, geometry);
          const cache = new FlowCache();
          const plan = await measureEditor(chapter.view, cache, signal, geometry);
          if (!plan) throw Error("Missing page boundary layout");
          chapter.applyLayout(source, plan);
          const repeated = await measureEditor(chapter.view, cache, signal, geometry);
          const line = last();
          const continuation = plan.decisions?.find(item => item.kind === "table-continuation");
          const cut = plan.decisions?.find(item => item.kind === "break");
          reports.push({
            kind, delta, pages: plan.pages, cuts: plan.breaks.length,
            reasons: cut?.reasons,
            trigger: cut && cut.trigger.from - cut.from,
            headers: plan.furniture?.length,
            top: line.top - origin, bottom: line.bottom - origin,
            limit: geometry.contentHeight,
            nextStart: geometry.stride + (continuation?.height ?? 0),
            stable: JSON.stringify(plan) === JSON.stringify(repeated),
            preserved: root.textContent === source.textContent,
          });
        } finally {
          chapter?.destroy();
          page.remove();
        }
      }
    }
    return reports;
  } finally {
    style.remove();
  }
}
