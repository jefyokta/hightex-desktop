import type { Editor } from "@tiptap/core";
import { paginationKey } from "@/editor/pagination/state";
import { requireChapter } from "@/editor/htx";
import { reviewing } from "@/editor/review-state";
import { SectionViewport } from "@/document-engine/projection/section-viewport";
import { portion } from "./inspection";
import type { ReadCall } from "../../shared/writing";
import { sha256Text } from "@/utils/sha256";

// Rasterize the document projection in an isolated SVG image. Never capture the window.
async function preview(paper: HTMLElement, geometry: {width: number; height: number; stride: number},
  count: number, page: number, signal: AbortSignal) {
  const viewport = new SectionViewport(paper, geometry, count);
  try {
    viewport.select(page);
    const clone = viewport.context;
    clone.querySelectorAll("script,iframe,input,textarea,button,select,object,embed,[data-editor-ui]").forEach(n => n.remove());
    for (const img of clone.querySelectorAll("img")) {
      img.removeAttribute("srcset");
      if (img.src.startsWith("blob:")) {
        const blob = await (await fetch(img.src, { signal })).blob();
        img.src = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(reader.error);
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(blob);
        });
      }
      if (!img.src.startsWith("data:image/")) throw Error("Page contains an unavailable image");
    }
    const style = document.createElement("style");
    style.textContent = [...document.styleSheets].flatMap(sheet => {
      try { return [...sheet.cssRules].map(rule => rule.cssText); }
      catch { return []; }
    }).join("\n");
    const container = document.createElement("div");
    const width = Math.ceil(geometry.width), height = Math.ceil(geometry.height);
    container.style.cssText = "background:white;position:relative;overflow:hidden;width:100%;height:100%";
    container.append(style, clone);
    const xml = new XMLSerializer().serializeToString(container);
    const image = new Image();
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`);
    await image.decode();
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    const data = canvas.toDataURL("image/png").split(",")[1];
    if (!data || data.length > 6000000) throw Error("Page preview exceeds the image limit");
    return { mimeType: "image/png", data };
  } finally { viewport.dispose(); }
}

export async function inspectLayout(editor: Editor, args: Extract<ReadCall, { name: "inspect_layout" }>["args"], signal: AbortSignal) {
  const chapter = requireChapter(editor);
  const state = paginationKey.getState(editor.state);
  const root = editor.view.dom;
  const style = getComputedStyle(root.querySelector("p") ?? root);
  const scope = { chapter: chapter.getChapter(), scope: "active chapter", units: "CSS px" };
  if (!state?.enabled || reviewing(editor)) return { ...scope, status: "unavailable" };
  const { layout, result } = state;
  if (!result || state.pending || layout.error || state.error || result.pages !== layout.pages ||
      result.identity.sectionId !== chapter.getId() || result.identity.documentId !== chapter.getDocumentId())
    return { ...scope, status: state.pending ? "pending" : "unavailable", issue: state.diagnostic?.code };
  const doc = editor.state.doc;
  const revision = await sha256Text(JSON.stringify([doc.toJSON(), result.identity, state.options, layout.breaks]));
  const current = () => {
    signal.throwIfAborted();
    if (editor.isDestroyed || editor.state.doc !== doc || paginationKey.getState(editor.state)?.result !== result ||
        paginationKey.getState(editor.state)?.pending || requireChapter(editor) !== chapter || reviewing(editor))
      throw Error("Layout changed. Request the current layout.");
  };
  current();
  if (args.revision && args.revision !== revision) throw Error("Layout revision changed");
  const geometry = result.geometry;
  const common = { ...scope, revision, pages: layout.pages };
  if (args.view === "settings") return { ...common, geometry, font: style.fontFamily, size: style.fontSize, lineHeight: style.lineHeight };
  if (args.view === "page_count") return common;
  const breaks = result.decisions.filter(item => item.kind === "break");
  if (args.view === "diagnostics") {
    const issues = (result.issues ?? []).map(issue => {
      const source = issue.source;
      const target = source && result.targets.find(item => item.source.from === source.from);
      return { ...issue, page: target?.page ?? (layout.pages === 1 ? 1 : undefined) };
    });
    return { ...common, diagnostic: state.diagnostic?.code, ...portion(issues, args) };
  }
  const page = args.page ?? 1;
  if (page > layout.pages) throw Error("Page outside active chapter");
  if (args.view === "preview") {
    const paper = root.closest<HTMLElement>(".page");
    if (!paper || paper.querySelector(".tiptap") !== root) return { ...common, status: "unavailable" };
    const image = await preview(paper, geometry, layout.pages, page, signal);
    current();
    return { ...common, page, ...image };
  }
  const edge = (at: number) => {
    const markers = breaks.filter(item => item.toPage === at);
    // Independently split table cells need separate ranges. A single slice would misrepresent them.
    return markers.length === 1 ? markers[0].source.from : undefined;
  };
  const from = page === 1 ? 0 : edge(page);
  const to = page === layout.pages ? doc.content.size : edge(page + 1);
  const continuations = result.decisions.filter(item => item.kind === "table-continuation" && item.page === page);
  if (from === undefined || to === undefined || from > to) {
    const boundaries = breaks.filter(item => item.toPage === page || item.fromPage === page);
    return { ...common, page, status: "non-contiguous or unavailable source mapping", continuations,
      ...portion(boundaries, args) };
  }
  const content = doc.slice(from, to, true).content.toJSON() ?? [];
  return { ...common, page, from, to, ...portion(content, args), continuations };
}
