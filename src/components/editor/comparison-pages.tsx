import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DocumentComparison } from "@/editor/storage/document-comparison";
import type { ChapterHighlights } from "@/editor/storage/comparison-inline";
import type { ComparisonStop } from "@/editor/storage/comparison-navigation";
import { pairedBlock } from "@/editor/storage/comparison-blocks";
import { paginationReport } from "@/editor/pagination/report-error";
import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import { comparisonLayout, type ChapterLayout, type Side } from "./comparison-layout";

type Pane = { layout: ChapterLayout; scroll: HTMLDivElement; scale: number; target?: number };
type Panes = Partial<Record<Side, Pane>>;

function scrollTo(pane: Pane, top: number) {
  pane.scroll.scrollTop = top;
  pane.target = pane.scroll.scrollTop;
}

function synchronize(from: Pane, to: Pane, side: Side, current: ComparisonStop) {
  const center = (from.scroll.scrollTop + from.scroll.clientHeight / 2) / from.scale;
  const blocks = from.layout.positions;
  let i = blocks.length - 1;
  while (i > 0 && blocks[i].top > center) i--;
  if (!blocks[i]) return;
  const other = pairedBlock(i, side, current.item.blocks.changes);
  const start = to.layout.positions[other]?.top ?? to.layout.height;
  const end = to.layout.positions[other + 1]?.top ?? to.layout.height;
  const span = (blocks[i + 1]?.top ?? from.layout.height) - blocks[i].top;
  const ratio = span > 0 ? (center - blocks[i].top) / span : 0;
  const y = (start + ratio * (end - start)) * to.scale;
  scrollTo(to, from.scroll.scrollTop === 0 ? 0 : y - to.scroll.clientHeight / 2);
}

export function ComparisonPages({ comparison, current, side, inline }: {
  comparison: DocumentComparison; current: ComparisonStop; side: Side; inline: Record<Side, ChapterHighlights>;
}) {
  const [zoom, setZoom] = useState(0);
  const [sync, setSync] = useState(true);
  const [layouts, setLayouts] = useState<Partial<Record<Side, ChapterLayout>>>({});
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const panes = useRef<Panes>({});
  const { item } = current;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    setLayouts({});
    async function load() {
      const result: Partial<Record<Side, ChapterLayout>> = {};
      for (const value of ["main", "branch"] as const) {
        const nodes = value === "main" ? item.entry.beforeNodes : item.entry.afterNodes;
        if (!nodes?.length) continue;
        result[value] = await comparisonLayout(comparison, item, value, inline[value], signal);
        signal.throwIfAborted();
      }
      setLayouts(result);
    }
    void load().catch(cause => {
      if (signal.aborted) return;
      controller.abort();
      setError(cause instanceof Error ? cause.message : String(cause));
      const report = paginationReport(cause, "Compare chapter " + item.entry.key);
      if (report) throw report;
    });
    return () => controller.abort();
  }, [item, comparison, inline, retry]);
  const delta = (layouts.branch?.pages ?? 0) - (layouts.main?.pages ?? 0);
  if (error) return <div role="alert" className="m-auto space-y-3 p-5 text-sm">
    <p>{t("editor.branches.compare_render_failed")}</p><p className="select-text text-muted-foreground">{error}</p>
    <Button variant="outline" size="sm" onClick={() => setRetry(n => n + 1)}>{t("forms.retry")}</Button>
  </div>;
  if (!layouts.main && !layouts.branch) return <p className="m-auto text-sm" role="status">
    {t(item.entry.beforeNodes?.length || item.entry.afterNodes?.length ? "editor.branches.loadingPages" : "editor.branches.compare_empty_chapter")}
  </p>;
  return <>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-1.5 text-xs">
      <span className="mr-auto">{delta ? t("editor.branches.pageDelta", { delta: delta > 0 ? "+" + delta : delta }) : t("editor.branches.samePages")}</span>
      {layouts.main && layouts.branch && <label className="hidden cursor-pointer items-center gap-2 lg:flex">
        <input type="checkbox" checked={sync} onChange={event => setSync(event.target.checked)} />
        {t("editor.branches.sync")}
      </label>}
      <select aria-label={t("editor.branches.zoom")} className="rounded border bg-background px-2 py-1" value={zoom}
        onChange={event => setZoom(Number(event.target.value))}>
        <option value={0}>{t("editor.branches.fit")}</option>
        {[50, 75, 100, 125, 150].map(n => <option key={n} value={n / 100}>{n}%</option>)}
      </select>
    </div>
    <div className="grid min-h-0 flex-1 grid-cols-1 bg-muted lg:grid-cols-2 lg:divide-x">
      {(["main", "branch"] as const).map(value => {
        const layout = layouts[value];
        return <div key={value} data-comparison-pane={value} className={`${side === value ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:flex`}>
          {layout ? <PagePane {...{ layout, current, zoom, sync }} side={value} panes={panes.current} />
            : <p className="m-auto text-sm">{t("editor.branches.compare_absent")}</p>}
        </div>;
      })}
    </div>
  </>;
}

function PagePane({ layout, current, side, zoom, sync, panes }: {
  layout: ChapterLayout; current: ComparisonStop; side: Side; zoom: number; sync: boolean; panes: Panes;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const focus = current.range?.[side];
  useLayoutEffect(() => {
    const scroll = viewport.current!;
    const host = holder.current!;
    host.append(layout.surface);
    const pane: Pane = { scroll, layout, scale: 1 };
    panes[side] = pane;
    const resize = () => {
      if (!scroll.clientWidth || !scroll.clientHeight) return;
      pane.scale = zoom || Math.max(0.1, (scroll.clientWidth - 32) / layout.width);
      host.style.width = `${layout.width * pane.scale}px`;
      host.style.height = `${layout.height * pane.scale}px`;
      layout.surface.style.transform = `scale(${pane.scale})`;
      const target = focus && (layout.positions[focus.from]?.focus ?? layout.height);
      scrollTo(pane, target ? target * pane.scale - scroll.clientHeight / 3 : 0);
    };
    for (const rect of layout.overlay.querySelectorAll<HTMLElement>("[data-block]")) {
      const i = Number(rect.dataset.block);
      rect.toggleAttribute("data-current", !!focus && i >= focus.from && i < focus.to);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(scroll);
    resize();
    return () => {
      observer.disconnect();
      delete panes[side];
      layout.surface.remove();
    };
  }, [layout, focus, side, zoom, panes]);
  function move(offset: number) {
    const pane = panes[side];
    if (pane) scrollTo(pane, (page - 1 + offset) * layout.stride * pane.scale);
    const other = panes[side === "main" ? "branch" : "main"];
    if (sync && pane && other?.scroll.clientWidth) synchronize(pane, other, side, current);
  }
  return <>
    <div ref={viewport} data-comparison-scroll={side} tabIndex={0} className="min-h-0 flex-1 overflow-auto p-3"
      onScroll={() => {
        const pane = panes[side];
        if (!pane) return;
        const { scroll, scale } = pane;
        setPage(Math.min(layout.pages, 1 + Math.floor((scroll.scrollTop + scroll.clientHeight / 2) / scale / layout.stride)));
        if (pane.target === scroll.scrollTop) return;
        pane.target = undefined;
        const other = panes[side === "main" ? "branch" : "main"];
        if (sync && other?.scroll.clientWidth) synchronize(pane, other, side, current);
      }}>
      <div ref={holder} data-comparison-side={side} className="relative mx-auto overflow-hidden" />
    </div>
    <div className="flex items-center justify-center gap-2 border-t bg-background py-1 text-xs tabular-nums">
      {focus && focus.from === focus.to && <span>{t("editor.branches.compare_gap")}</span>}
      <Button size="xs" variant="ghost" aria-label={t("editor.branches.prevPage")} disabled={page <= 1}
        onClick={() => move(-1)}><ChevronLeft /></Button>
      {t("editor.branches.pagePosition", { page, total: layout.pages })}
      <Button size="xs" variant="ghost" aria-label={t("editor.branches.nextPage")} disabled={page >= layout.pages}
        onClick={() => move(1)}><ChevronRight /></Button>
    </div>
  </>;
}
