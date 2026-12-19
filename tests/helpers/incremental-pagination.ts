import type { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { chapterSnapshotSource } from "@/editor/chapter/snapshot-source";
import { PagePlanner } from "@/editor/pagination/flow/page-planner";
import { FlowCache } from "@/editor/pagination/flow/flow-cache";
import { LayoutSnapshot } from "@/editor/pagination/measurement/layout-snapshot";
import { measureEditor } from "@/editor/pagination/measurement/measure-chapter";
import { applyPageGeometry, DEFAULT_PAGINATION } from "@/editor/pagination/options";

/** Count work on one isolated view, comparing every edit to a fresh layout. */
export async function incrementalPagination(schema: Schema) {
  const page = document.createElement("div");
  page.className = "page ch";
  page.dataset.paginationSurface = "";
  page.style.cssText = "position:absolute;left:-100000px;top:0";
  applyPageGeometry(page, DEFAULT_PAGINATION);
  const sentence = "Pengukuran baris menjaga posisi teks dan urutan paragraf. ";
  const content = Array.from({ length: 24 }, (_, index) => ({
    type: "paragraph",
    content: [{ type: "text", text: index + " " + sentence.repeat(5) }],
  }));
  const source = chapterSnapshotSource(schema, content, "fixture.incremental");
  const view = new EditorView(page, {
    state: EditorState.create({ doc: source }),
    editable: () => false,
    attributes: { class: "tiptap", "data-editor-pagination": "true" },
  });
  document.body.append(page);
  const signal = AbortSignal.timeout(8000);
  const charRect = LayoutSnapshot.prototype.charRect;
  const planner = PagePlanner.prototype as unknown as { place(index: number): number };
  const place = planner.place;
  const reports = [];
  try {
    await document.fonts.ready;
    for (const [name, index] of [["start", 0], ["middle", 12], ["end", 23]] as const) {
      const cache = new FlowCache();
      view.updateState(EditorState.create({ doc: source }));
      await measureEditor(view, cache, signal);
      const measured = cache.measured;
      const reused = cache.reused;
      let position = 1;
      for (let i = 0; i < index; i++) position += source.child(i).nodeSize;
      view.updateState(view.state.apply(view.state.tr.insertText(sentence.repeat(7), position)));
      let anchors = 0;
      let visits = 0;
      let skipped = 0;
      LayoutSnapshot.prototype.charRect = function (from) {
        if (this.model === view.state.doc) anchors++;
        return charRect.call(this, from);
      };
      planner.place = function (index) {
        const next = place.call(this, index);
        visits++;
        skipped += Math.max(0, next - index - 1);
        return next;
      };
      const edited = await measureEditor(view, cache, signal);
      const warm = { anchors, visits, skipped };
      anchors = visits = skipped = 0;
      const fresh = await measureEditor(view, new FlowCache(), signal);
      LayoutSnapshot.prototype.charRect = charRect;
      planner.place = place;
      if (!edited || !fresh) throw Error("Missing incremental layout");
      reports.push({
        name, warm, cold: { anchors, visits, skipped }, pages: edited.pages,
        measured: cache.measured - measured, reused: cache.reused - reused,
        matches: JSON.stringify(edited) === JSON.stringify(fresh),
      });
    }
    return reports;
  } finally {
    LayoutSnapshot.prototype.charRect = charRect;
    planner.place = place;
    view.destroy();
    page.remove();
  }
}
