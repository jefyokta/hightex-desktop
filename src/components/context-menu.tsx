import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useContextMenuStore, ContextMenuItem } from "@/hooks/use-context-menu";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { t } from "@/utils/lang";
import { cn } from "@/lib/utils";

const ActionItem = ({
  item,
  close,
  group,
}: {
  group?: string;
  item: Extract<ContextMenuItem, { label: string; onClick: () => void }>;
  close?: () => void;
}) => (
  <button
    type="button"
    role="menuitem"
    tabIndex={-1}
    data-menu-group={group}
    aria-haspopup={group ? "menu" : undefined}
    title={item.reason}
    disabled={item.disabled}
    onMouseDown={(e) => {
      e.preventDefault();
      e.stopPropagation();
    }}
    onClick={() => {
      close?.();
      item.onClick();
    }}
    className={cn(
      "relative flex w-full select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors",
      item.disabled
        ? "cursor-not-allowed opacity-50"
        : item.danger
          ? "text-destructive hover:bg-destructive/10 focus:bg-destructive/10 dark:hover:bg-destructive/20 dark:focus:bg-destructive/20"
          : "hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground cursor-pointer",
    )}
  >
    {item.icon && (
      <span className={cn("flex size-4 shrink-0 items-center justify-center", !item.danger && "text-muted-foreground")}>
        {item.icon}
      </span>
    )}
    <span className="min-w-0 flex-1 text-left">
      {item.label}
      {item.reason && <small className="block text-xs">{item.reason}</small>}
    </span>
    {group && <ChevronRight size={14} />}
    {item.active && <Check size={15} />}
    {item.shortcut && (
      <span className="ml-auto text-xs tracking-widest text-muted-foreground">
        {item.shortcut}
      </span>
    )}
  </button>
);

export const ContextMenuPopup = () => {
  const { visible, x, y, items, close, target } = useContextMenuStore();
  const menuRef = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState<string>();
  const group = items.find(item => item.type === "group" && item.id === section);
  const submenu = group?.type === "group" ? group : null;
  const anchor = useRef({ x: 0, y: 0 });
  const previousFocus = useRef<HTMLElement | null>(null);
  const focusAfter = useRef<string | null>(null);
  const back = () => {
    focusAfter.current = `button[data-menu-group="${section}"]`;
    setSection(undefined);
  };

  useEffect(() => {
    if (!visible) {
      setSection(undefined);
      focusAfter.current = null;
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) close();
    };
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) close();
    };
    const previous = document.activeElement;
    previousFocus.current = previous instanceof HTMLElement ? previous : null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return;
      if (e.key === "ArrowRight" && document.activeElement instanceof HTMLButtonElement &&
          document.activeElement.dataset.menuGroup) {
        e.preventDefault();
        document.activeElement.click();
        return;
      }
      if (e.key === "ArrowLeft" && menuRef.current?.dataset.section) {
        e.preventDefault();
        menuRef.current.querySelector<HTMLButtonElement>("[data-menu-back]")?.click();
        return;
      }
      if (e.key === "Escape" || e.key === "Tab") {
        e.stopPropagation();
        if (e.key === "Escape") e.preventDefault();
        close();
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
        return;
      }
      if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
      const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? []);
      if (!buttons.length) return;
      e.preventDefault();
      e.stopPropagation();
      const current = buttons.findIndex(button => button === document.activeElement);
      const last = buttons.length - 1;
      const next = e.key === "Home" ? 0 : e.key === "End" ? last
        : e.key === "ArrowDown" ? (current + 1) % buttons.length
        : current <= 0 ? last : current - 1;
      buttons[next].focus();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [visible, close]);

  useLayoutEffect(() => {
    if (!visible || !menuRef.current) return;
    const el = menuRef.current;
    const { innerWidth, innerHeight } = window;
    // The opening zoom scales the client rect. Position the full-size menu.
    const { offsetWidth: width, offsetHeight: height } = el;
    const top = y + height > innerHeight - 8 && y - height >= 8 ? y - height : y;
    if (!submenu) anchor.current = { x, y: top };
    el.style.left = `${Math.max(8, Math.min(anchor.current.x, innerWidth - width - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(anchor.current.y, innerHeight - height - 8))}px`;
    el.scrollTop = 0;
    if (focusAfter.current) {
      el.querySelector<HTMLButtonElement>(focusAfter.current)?.focus({ preventScroll: true });
      focusAfter.current = null;
    }
  }, [visible, x, y, items, submenu]);

  if (!visible) return null;

  const renderItem = (item: ContextMenuItem, index: number) => {
    if (item.type === "separator") {
      return <div key={index} role="separator" className="-mx-1 my-1 h-px bg-border" />;
    }

    if (item.type === "group") {
      return (
        <ActionItem
          key={item.id}
          group={item.id}
          item={{
            ...item, type: "item",
            onClick: () => {
              focusAfter.current = "button:enabled:not([data-menu-back])";
              setSection(item.id);
            },
          }}
        />
      );
    }

    return <ActionItem key={index} item={item} close={() => {
      if (previousFocus.current?.isConnected) previousFocus.current.focus({ preventScroll: true });
      close();
    }} />;
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      data-editor-ui
      data-editor-context-menu
      data-section={submenu?.id}
      data-table-menu={target?.closest("td, th, [data-table-grip], [data-table-options]") ? "" : undefined}
      aria-label={submenu?.label}
      style={{ position: "fixed", top: y, left: x, zIndex: 9999 }}
      className={cn(
        "w-max min-w-56 max-w-[calc(100vw-1rem)] max-h-[calc(100vh-1rem)] overflow-y-auto rounded-md border p-1",
        "bg-popover text-popover-foreground shadow-md font-sans",
        "animate-in fade-in-0 zoom-in-95",
        "data-[state=open]:animate-in data-[state=closed]:animate-out",
      )}
    >
      {submenu ? (
        <>
          <button type="button" role="menuitem" data-menu-back tabIndex={-1}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm font-medium hover:bg-accent focus:bg-accent focus:outline-none"
            onMouseDown={event => event.preventDefault()}
            aria-label={t("editor.tableTools.back")} onClick={back}>
            <ChevronLeft size={16} />{submenu.label}
          </button>
          <div role="separator" className="-mx-1 my-1 h-px bg-border" />
          {submenu.children.map(renderItem)}
        </>
      ) : items.map(renderItem)}
    </div>,
    document.body,
  );
};
