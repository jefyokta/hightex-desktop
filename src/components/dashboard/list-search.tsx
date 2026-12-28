import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { t } from "@/utils/lang";

type Props = {
  value: string;
  change: (value: string) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  tour?: string;
};

export function ListSearch({ value, change, label, placeholder, disabled, tour }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.key !== "/" ||
        event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || !input.current || input.current.disabled || !input.current.getClientRects().length) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector('[role="menu"], [role="listbox"], [data-tour-panel]')) return;
      const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
      if (dialog && !dialog.contains(input.current)) return;
      event.preventDefault();
      input.current.select();
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);

  const update = (text: string) => {
    change(text);
    input.current?.closest("#workspace-content")?.scrollTo({ top: 0, behavior: "instant" });
  };
  const clear = () => {
    update("");
    input.current?.focus();
  };
  return (
    <div className="workspace-search relative">
      <Search aria-hidden className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
      <Input ref={input} type="search" data-tour={tour} disabled={disabled} value={value}
        aria-keyshortcuts="/" aria-label={label} title={label} placeholder={placeholder ?? label}
        className="h-10 px-10 text-sm" onChange={event => update(event.target.value)}
        onKeyDown={event => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing || !value) return;
          event.preventDefault();
          clear();
        }} />
      {value ? (
        <button type="button" disabled={disabled} aria-label={t("workspace.clear_search")} onClick={clear}
          className="absolute top-1 right-1 grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="size-4" />
        </button>
      ) : <kbd aria-hidden className="pointer-events-none absolute top-2.5 right-3">/</kbd>}
    </div>
  );
}
