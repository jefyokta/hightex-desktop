import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { chapterLabel } from "@/editor/session";
import { useChapterNavigation } from "@/hooks/use-editor-navigation";
import { t } from "@/utils/lang";

type Tab = { id: string; title: string };

export function ChapterTabs() {
  const { chapter, chapters, goTo } = useChapterNavigation();
  const [tabs, setTabs] = useState<Tab[]>([]);
  const recent = useRef<string[]>([]);
  const selected = useRef<HTMLButtonElement>(null);
  const active = chapter?.getId();

  useLayoutEffect(() => {
    if (!active) return;
    const available = new Map(chapters.map(item => [item.getId(), chapterLabel(item)]));
    recent.current = [active, ...recent.current.filter(id => id !== active && available.has(id))];
    setTabs(previous => {
      const ids = new Set([...previous.map(item => item.id), active]);
      return Array.from(ids).filter(id => available.has(id))
        .map(id => ({ id, title: available.get(id)! }));
    });
  }, [active, chapters]);

  useLayoutEffect(() => {
    const button = selected.current;
    const strip = button?.closest("nav");
    if (!strip || !button) return;
    const tab = button.parentElement;
    if (!tab) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = right - strip.clientWidth;
  }, [active, tabs]);

  function open(id: string) {
    goTo(chapters.find(item => item.getId() === id));
  }

  function close(id: string) {
    if (tabs.length < 2 || !active) return;
    recent.current = recent.current.filter(item => item !== id);
    if (active === id) open(recent.current[0]);
    setTabs(items => items.filter(item => item.id !== id));
  }

  if (!tabs.length) return null;
  return (
    <nav data-chapter-tabs aria-label={t("writing.tabs")}
      className="relative flex gap-1 overflow-x-auto border-t text-xs">
      {tabs.map(({ id, title }) => (
        <div key={id} className={`flex shrink-0 items-center gap-1 border-b-2 px-1 hover:bg-accent ${active === id
          ? "border-[var(--workspace-brand)] font-medium text-foreground" : "border-transparent text-muted-foreground"}`}>
          <button type="button" className="max-w-48 truncate px-2 py-2 focus-visible:outline-offset-[-2px]"
            ref={active === id ? selected : undefined}
            title={title} aria-current={active === id ? "page" : undefined}
            disabled={!active} onClick={() => open(id)}>{title}</button>
          {tabs.length > 1 && (
            <button type="button" className="rounded p-1 hover:bg-muted hover:text-foreground"
              disabled={!active} aria-label={t("writing.closeTab", { title })} onClick={() => close(id)}>
              <X className="size-3.5" />
            </button>
          )}
        </div>
      ))}
    </nav>
  );
}
