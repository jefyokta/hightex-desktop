import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useConfig } from "@/hooks/use-config";
import { Page } from "@/components/dashboard/page";
import { AppInfoSection } from "@/components/settings/app-info-section";
import { CategorySection } from "@/components/settings/category-section";
import { DataSettings } from "@/components/settings/data-settings";
import {
  AppearanceSettings,
  EditorPreferences,
  ExportPreferences,
} from "@/components/settings/preferences-settings";
import { ZoteroSettings } from "@/components/settings/zotero-settings";
import { ListFilter } from "@/components/dashboard/list-filter";
import { t } from "@/utils/lang";
import { cn } from "@/lib/utils";
import {
  Database,
  Download,
  Info,
  Layers,
  Palette,
  PenLine,
  Quote,
} from "lucide-react";

const sections = [
  { id: "appearance", title: "settings.appearance", Icon: Palette, Component: AppearanceSettings },
  { id: "editor", title: "settings.editor.title", Icon: PenLine, Component: EditorPreferences },
  { id: "export", title: "settings.export.export", Icon: Download, Component: ExportPreferences },
  { id: "zotero", title: "settings.zotero.zotero", Icon: Quote, Component: ZoteroSettings },
  { id: "categories", title: "settings.categories.title", Icon: Layers, Component: CategorySection },
  { id: "data", title: "settings.data.title", Icon: Database, Component: DataSettings },
  { id: "about", title: "settings.about.title", Icon: Info, Component: AppInfoSection },
] as const;

export function Settings() {
  const { config } = useConfig();
  const { hash, key } = useLocation();
  const navigate = useNavigate();
  const content = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("settings-appearance");
  const ready = Boolean(config);

  useLayoutEffect(() => {
    const panel = content.current;
    if (!panel) return;
    const workspace = panel.closest("#workspace-content");
    const scroller = workspace ?? document.scrollingElement;
    if (!scroller) return;
    const scrollEvents = workspace ?? window;
    const landmarks = Array.from(panel.querySelectorAll<HTMLElement>(":scope > section"));
    const first = landmarks[0];
    const last = landmarks[landmarks.length - 1];
    const target = landmarks.find(({ id }) => hash === `#${id}`);
    if (target) target.scrollIntoView({ block: "start", behavior: "instant" });
    else scroller.scrollTop = 0;

    // Several short sections can share the last reachable scroll position.
    let requested = target;
    const update = () => {
      const offset = Number.parseFloat(getComputedStyle(first).scrollMarginTop);
      const top = (workspace?.getBoundingClientRect().top ?? 0) + offset + 1;
      const atEnd = scroller.scrollTop > 0 &&
        scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 1;
      if (atEnd) {
        setActive((requested ?? last).id);
        return;
      }
      requested = undefined;
      let visible = first;
      for (const landmark of landmarks) {
        if (landmark.getBoundingClientRect().top > top) break;
        visible = landmark;
      }
      setActive(visible.id);
    };

    const observer = new ResizeObserver(update);
    observer.observe(panel);
    observer.observe(scroller);
    scrollEvents.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      scrollEvents.removeEventListener("scroll", update);
    };
  }, [hash, key, ready]);

  if (!ready) return null;

  return (
    <Page tone="ink" title={t("settings.title")} description={t("settings.subtitle")}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-7">
        <nav
          aria-label={t("settings.title")}
          className="sticky top-0 z-10 bg-background py-3 lg:top-5 lg:w-44 lg:shrink-0 lg:py-0"
        >
          <div className="lg:hidden">
            <ListFilter
              label={t("settings.title")}
              value={active}
              onChange={(value) => void navigate({ hash: `#${value}` })}
              options={sections.map(({ id, title }) => ({
                value: `settings-${id}`,
                label: t(title),
              }))}
            />
          </div>
          <ul className="hidden space-y-1 lg:block">
            {sections.map(({ id, title, Icon }) => {
              const target = `settings-${id}`;
              return (
                <li key={id}>
                  <Link
                    to={`#${target}`}
                    aria-current={active === target ? "location" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground",
                      active === target &&
                        "bg-[var(--workspace-selection)] font-medium text-[var(--workspace-selection-ink)]",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t(title)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div ref={content} className="workspace-preferences min-w-0 flex-1 space-y-5">
          {sections.map(({ id, title, Component }) => (
            <section
              key={id}
              id={`settings-${id}`}
              aria-label={t(title)}
              className="scroll-mt-20 lg:scroll-mt-5"
            >
              <Component />
            </section>
          ))}
        </div>
      </div>
    </Page>
  );
}
