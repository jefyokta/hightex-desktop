import { useLayoutEffect, useRef, useState } from "react";
import { MessageSquareText, BookOpenText, Braces, PanelLeftClose, PanelLeftOpen, Settings2 } from "lucide-react";
import { useAppLanguage } from "@/hooks/use-app-language";
import { type SidebarTab, tabs, useExpandableSidebar } from "@/hooks/use-expandable-sidebar";
import { t } from "@/utils/lang";

const panels = Object.keys(tabs) as SidebarTab[];
const icons = {
  guidance: MessageSquareText,
  citation: BookOpenText,
  setting: Settings2,
  variabl: Braces,
} satisfies Record<SidebarTab, typeof BookOpenText>;

export const ExpandableSideBar = () => {
  useAppLanguage();
  const { open, content, setContent, setOpen } = useExpandableSidebar();
  const trigger = useRef<HTMLButtonElement>(null);
  const activeTab = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [mounted, setMounted] = useState(open);

  // Keep the outgoing panel only for its actual transition. Reopening can
  // reverse it in place without a timer or a second copy of the sidebar.
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    element.inert = !open;
    if (open) {
      setMounted(true);
      return;
    }
    const exit = element.getAnimations().find(
      animation => animation instanceof CSSTransition && animation.transitionProperty === "transform",
    );
    if (!exit) {
      setMounted(false);
      return;
    }
    let cancelled = false;
    const finish = () => {
      if (!cancelled) setMounted(false);
    };
    void exit.finished.then(finish, finish);
    return () => { cancelled = true; };
  }, [open]);

  const label = t("editor.inline.toolbar_sidebar");
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      className="writing-sidebar"
      data-open={open}
      onKeyDown={event => {
        if (!open || event.key !== "Escape" || event.defaultPrevented) return;
        if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
        if (event.target.closest("input, textarea, select, [contenteditable], [role=combobox]")) return;
        event.stopPropagation();
        close();
      }}
    >
      <button
        ref={trigger}
        type="button"
        data-tour="editor-sidebar"
        aria-label={open ? t("common.close") + " · " + label : label}
        title={open ? t("common.close") : label}
        aria-expanded={open}
        aria-controls={open ? "writing-panel" : undefined}
        className="writing-sidebar-toggle"
        onKeyDown={event => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
          requestAnimationFrame(() => activeTab.current?.focus());
        }}
        onClick={() => setOpen(previous => !previous)}
      >
        {open ? <PanelLeftClose /> : <PanelLeftOpen />}
      </button>
      {(open || mounted) && (
        <button
          type="button"
          tabIndex={-1}
          disabled={!open}
          aria-hidden={!open}
          className="writing-panel-backdrop"
          aria-label={t("common.close")}
          onClick={close}
        />
      )}
      {(open || mounted) && (
        <aside ref={panel} id="writing-panel" aria-label={label}>
          <div className="writing-tabs" role="group" aria-label={label}>
            {panels.map((key) => {
              const Icon = icons[key];
              const name = key === "setting"
                ? t("editor.inline.document_tab")
                : t(tabs[key].name);
              return (
                <button
                  type="button"
                  key={key}
                  ref={content === key ? activeTab : undefined}
                  data-tour={`editor-tab-${key}`}
                  aria-pressed={content === key}
                  aria-label={name}
                  title={name}
                  onKeyDown={event => {
                    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                    if (!step) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const index = (panels.indexOf(key) + step + panels.length) % panels.length;
                    event.currentTarget.parentElement?.querySelectorAll("button")[index]?.focus();
                  }}
                  onClick={() => setContent(key)}
                >
                  <Icon aria-hidden="true" />
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
          <div key={content} className="writing-tab-body">
            {tabs[content].element}
          </div>
        </aside>
      )}
    </div>
  );
};
