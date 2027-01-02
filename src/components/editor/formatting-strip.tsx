import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, useState, type PropsWithChildren } from "react";
import { t } from "@/utils/lang";

// Keep navigation and file actions anchored when the writing tools overflow.
export function FormattingStrip({ children, blockEdit }: PropsWithChildren<{ blockEdit(): boolean }>) {
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useLayoutEffect(() => {
    const element = strip.current;
    if (!element) return;
    const update = () => {
      const start = element.scrollLeft < 1;
      const end = element.scrollWidth - element.clientWidth - element.scrollLeft < 1;
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    };

    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    element.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, []);

  const scroll = (direction: number) => {
    const element = strip.current;
    if (element) element.scrollBy({ left: direction * Math.max(64, element.clientWidth - 36) });
  };

  return (
    <div className="writing-strip" role="group" aria-label={t("editor.inline.toolbar_formatting")}>
      <button
        type="button"
        className="writing-scroll start"
        hidden={edges.start}
        aria-label={t("editor.inline.toolbar_previous")}
        onClick={() => scroll(-1)}
      >
        <ChevronLeft />
      </button>
      <div className="writing-scrollport" ref={strip}>
        <div data-tour="editor-formatting" className="writing-groups" onClickCapture={event => {
          const button = (event.target as Element).closest("button");
          if (!button || !event.currentTarget.contains(button) ||
              button.dataset.tour === "branch-manager-trigger" || !blockEdit()) return;
          event.preventDefault();
          event.stopPropagation();
        }}>{children}</div>
      </div>
      <button
        type="button"
        className="writing-scroll end"
        hidden={edges.end}
        aria-label={t("editor.inline.toolbar_next")}
        onClick={() => scroll(1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
