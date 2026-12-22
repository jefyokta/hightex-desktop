import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { JSONContent } from "@tiptap/core";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import type { ChapterBlockChange } from "@/editor/storage/comparison-blocks";
import type { ChapterHighlights } from "@/editor/storage/comparison-inline";
import { markComparisonText } from "./comparison-highlights";
import { renderChapterContent } from "@/editor/chapter/render-content";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import "@/css/editor.css";
import "katex/dist/katex.min.css";
import "@/css/branch-comparison.css";

export function ComparisonChapter({
  model,
  nodes,
  chapterId,
  side,
  changed,
  inline,
  focus,
  focused,
  onReveal,
}: {
  model: DocumentRenderModel;
  nodes: JSONContent[];
  chapterId: string;
  side: "main" | "branch";
  changed: boolean[];
  inline?: ChapterHighlights;
  focus?: ChapterBlockChange["main"];
  focused: boolean;
  onReveal(): void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const revealTarget = useRef<Element | null>(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(1123);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const root = content.current;
    const viewport = container.current?.closest<HTMLElement>("[data-comparison-scroll]");
    if (!root || !viewport || !focus) return;

    // Observe the viewport too. A hidden tab or panel can become visible after
    // the selection changed, with a different line wrap and scroll position.
    const reveal = () => {
      if (!viewport.clientHeight) return;
      const highlight = root.querySelector(
        "[data-compare-current] :is([data-compare-text],[data-compare-object],[data-compare-anchor]),[data-compare-current][data-compare-object]",
      );
      const target = revealTarget.current ?? highlight ??
        root.children[Math.min(focus.from, root.children.length - 1)];
      if (!target) return;
      revealTarget.current = null;
      const top = viewport.getBoundingClientRect().top;
      const start = target.getBoundingClientRect().top - top + viewport.scrollTop;
      const last = !highlight && focus.to > focus.from ? root.children[focus.to - 1] ?? target : target;
      const end = last.getBoundingClientRect().bottom - top + viewport.scrollTop;
      viewport.scrollLeft = 0;
      viewport.scrollTop = highlight
        ? start - viewport.clientHeight / 3
        : focused ? Math.min(start - 18, Math.max(0, end + 18 - viewport.clientHeight)) : start - 24;
      if (highlight) target.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(viewport);
    observer.observe(root);
    return () => observer.disconnect();
  }, [focus, focused, scale, retry]);
  useLayoutEffect(() => {
    if (!content.current) return;
    const root = content.current;
    let dispose: (() => void) | undefined;
    try {
      const rendered = renderChapterContent(root, model, nodes, chapterId);
      dispose = rendered.dispose;
      Array.from(root.children).forEach((element, index) => {
        if (changed[index])
          element.setAttribute(
            "data-compare-change",
            side === "main" ? "removed" : "added",
          );
        const segments = inline?.get(index);
        if (segments) markComparisonText(element, segments);
      });
      const prefix = `comparison-${side}-${chapterId}-`;
      root.querySelectorAll<HTMLElement>("[id]").forEach((element) => {
        element.id = prefix + element.id;
      });
      root
        .querySelectorAll<HTMLAnchorElement>('a[href^="#"]')
        .forEach((link) => {
          link.setAttribute(
            "href",
            `#${prefix}${link.getAttribute("href")!.slice(1)}`,
          );
        });
      setFailed(false);
    } catch (error) {
      console.error("Could not render comparison chapter", error);
      root.replaceChildren();
      setFailed(true);
    }
    return () => {
      dispose?.();
      root.replaceChildren();
    };
  }, [model, nodes, chapterId, side, changed, inline, retry]);
  useLayoutEffect(() => {
    Array.from(content.current?.children ?? []).forEach((element, index) => {
      // Keep counters, references and loaded assets intact across mode changes.
      const hidden = focused && focus && (index < focus.from - 1 || index > focus.to);
      element.toggleAttribute("data-compare-hidden", !!hidden);
      element.toggleAttribute("inert", !!hidden);
      if (focus && index >= focus.from && index < focus.to)
        element.setAttribute("data-compare-current", "true");
      else element.removeAttribute("data-compare-current");
    });
  }, [model, nodes, changed, inline, focus, focused, retry]);
  useLayoutEffect(() => {
    if (focused) return;
    const measure = () => {
      if (container.current?.clientWidth && paper.current) {
        setScale(
          Math.min(
            1,
            Math.max(
              0.1,
              (container.current.clientWidth - 24) / paper.current.offsetWidth,
            ),
          ),
        );
        setHeight(paper.current.offsetHeight);
      }
    };
    const observer = new ResizeObserver(measure);
    if (container.current) observer.observe(container.current);
    if (paper.current) observer.observe(paper.current);
    measure();
    return () => observer.disconnect();
  }, [focused]);
  const staticChapter = [
    "id",
    "en",
    "abstract",
    "abstract-en",
    "presentation",
    "foreword",
  ].includes(chapterId);
  return (
    <div
      ref={container}
      className="comparison-chapter min-w-0 p-3"
      data-comparison-focused={focused || undefined}
      data-comparison-side={side}
    >
      {focused && focus && focus.from === focus.to && (
        <p className="mb-2 rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
          {t("editor.branches.compare_gap")}
        </p>
      )}
      {failed && (
        <div role="alert" className="space-y-2 p-4 text-sm">
          <p>{t("editor.branches.compare_render_failed")}</p>
          <Button
            variant="outline"
            onClick={() => setRetry((value) => value + 1)}
          >
            {t("forms.retry")}
          </Button>
        </div>
      )}
      <div
        className="relative mx-auto"
        hidden={failed}
        style={focused ? undefined : {
          width: 794 * scale,
          height: failed ? 0 : height * scale,
          overflow: "hidden",
        }}
      >
        <div
          ref={paper}
          className={`page ${staticChapter ? "static-chapter" : chapterId === "attachment" ? "attachment-chapter" : "ch"}`}
          style={
            {
              "--start-counter": Number.isFinite(Number(chapterId))
                ? Math.max(0, Number(chapterId) - 1)
                : 0,
              transform: focused ? undefined : `scale(${scale})`,
              transformOrigin: "top left",
            } as CSSProperties
          }
        >
          <div
            ref={content}
            className="tiptap ProseMirror"
            role="document"
            onClick={(event) => {
              const link = (event.target as HTMLElement).closest("a");
              if (!link) return;
              event.preventDefault();
              const href = link.getAttribute("href");
              if (!href?.startsWith("#")) return;
              const target = content.current?.querySelector(`#${CSS.escape(href.slice(1))}`);
              if (target?.closest("[data-compare-hidden]")) {
                revealTarget.current = target;
                onReveal();
              } else target?.scrollIntoView({ block: "nearest" });
            }}
          />
        </div>
      </div>
    </div>
  );
}
