import { DocumentRenderSession } from "@/document-export/document-render";
import { prepareFrozenDocument } from "@/document-export/source/prepare-document";
import { SectionViewport } from "@/document-engine/projection/section-viewport";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";
import type { DocumentComparison } from "@/editor/storage/document-comparison";
import type { ComparisonItem } from "@/editor/storage/comparison-navigation";
import type { ChapterHighlights } from "@/editor/storage/comparison-inline";
import { comparisonRects } from "./comparison-highlights";

export type Side = "main" | "branch";
export type ChapterLayout = Awaited<ReturnType<typeof comparisonLayout>>;

export async function comparisonLayout(
  comparison: DocumentComparison, item: ComparisonItem, side: Side, inline: ChapterHighlights, signal: AbortSignal,
) {
  const data = comparison[side];
  const model = comparison.sources[side];
  const chapter = item.entry.key;
  const source = model.chapters.find(c => c.id === chapter)?.content ?? [];
  const format = await DocumentCategoryFormat.readCustom(data);
  const input = await prepareFrozenDocument({
    data, model, sourceHash: comparison.review![side], appearance: document.documentElement.className,
  }, signal, format);
  const session = new DocumentRenderSession(input);
  let viewport: SectionViewport | undefined;
  try {
    await session.previewChapter(chapter, signal, async pages => {
      const first = pages[0]?.projection;
      if (!first) throw Error("Missing page projection for " + chapter);
      viewport = new SectionViewport(first.context, first.geometry, pages.length);
      await input.resources.prepare(viewport.context);
    });
    signal.throwIfAborted();
    const frame = viewport as SectionViewport | undefined;
    if (!frame) throw Error("Missing chapter preview");
    const { context, pages, geometry } = frame;
    const root = context.querySelector<HTMLElement>(".tiptap[data-editor-pagination]");
    if (!root) throw Error("Missing chapter body");
    const prefix = `compare-${side}-${chapter}-`;
    context.querySelectorAll<HTMLElement>("[id]").forEach(node => { node.id = prefix + node.id; });
    context.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach(link =>
      link.setAttribute("href", "#" + prefix + link.getAttribute("href")!.slice(1)));
    const children = Array.from(root.children).filter(el => !el.matches("[data-editor-page-break],[data-editor-ui]"));
    const generatedTitle = source[0]?.type !== "heading" || source[0]?.attrs?.level !== 1;
    const blocks = children.slice(generatedTitle && children[0]?.matches("h1") ? 1 : 0);
    const origin = context.getBoundingClientRect();
    const overlay = document.createElement("div");
    overlay.className = "comparison-overlay";
    overlay.ariaHidden = "true";
    const mark = (box: DOMRect, kind: string, index: number) => {
      const node = document.createElement("i");
      node.dataset.highlight = kind;
      node.dataset.block = String(index);
      Object.assign(node.style, {
        top: `${box.top - origin.top}px`, left: `${box.left - origin.left}px`,
        width: `${box.width}px`, height: `${box.height}px`,
      });
      overlay.append(node);
    };
    const positions = blocks.map((block, i) => {
      const box = block.getBoundingClientRect();
      const top = box.top - origin.top;
      const rects = item.blocks[side][i] ? comparisonRects(block, inline.get(i) ?? []) : [];
      if (item.blocks[side][i]) {
        if (rects.length) rects.forEach(({ box, kind }) => mark(box, kind, i));
        else mark(box, side === "main" ? "removed" : "added", i);
      }
      return { top, focus: rects.length ? rects[0].box.top - origin.top : top };
    });
    for (let page = 1; page < pages; page++) {
      const gap = document.createElement("div");
      gap.className = "comparison-page-gap";
      gap.style.top = `${(page - 1) * geometry.stride + geometry.height}px`;
      gap.style.height = `${geometry.stride - geometry.height}px`;
      overlay.append(gap);
    }
    const height = (pages - 1) * geometry.stride + geometry.height;
    const surface = document.createElement("div");
    surface.className = "comparison-paper";
    surface.style.width = `${geometry.width}px`;
    surface.style.height = `${height}px`;
    surface.append(context, overlay);
    const release = format?.mountStyle(document);
    signal.addEventListener("abort", () => { surface.remove(); release?.(); }, { once: true });
    return { surface, overlay, positions, pages, height, width: geometry.width, stride: geometry.stride };
  } finally {
    viewport?.dispose();
    session.destroy();
  }
}
