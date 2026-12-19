import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { t } from "@/utils/lang";

export function FieldPopover({
  anchor, title, children, saving, disabled, error, onClose, onSave, saveLabel, keywords,
}: {
  anchor: HTMLElement;
  title: string;
  children: ReactNode;
  saving: boolean;
  disabled?: boolean;
  error?: string;
  onClose(): void;
  onSave(): Promise<void>;
  saveLabel?: string;
  keywords?: boolean;
}) {
  const virtualRef = useRef(anchor);
  virtualRef.current = anchor;
  return (
    <Popover open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <PopoverAnchor virtualRef={virtualRef} />
      <PopoverContent
        data-editor-ui
        data-keyword-editor={keywords || undefined}
        aria-label={title}
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className="w-88 max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-4"
        onOpenAutoFocus={event => {
          const input = (event.target as HTMLElement).querySelector<HTMLInputElement>('input:not(:disabled)');
          if (!input) return;
          event.preventDefault();
          input.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (anchor.isConnected && document.activeElement === document.body)
            anchor.focus({ preventScroll: true });
        }}
      >
        <form
          className="space-y-4"
          aria-busy={saving}
          onSubmit={event => {
            event.preventDefault();
            event.stopPropagation();
            if (!disabled && !saving) void onSave();
          }}
        >
          {children}
          {error && <p role="alert" className="text-xs text-destructive [overflow-wrap:anywhere]">{error}</p>}
          <footer className="flex justify-end gap-2 border-t pt-3">
            <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" size="sm" disabled={saving || disabled}>
              {saving ? t("editor.expandable.setting.saving") : saveLabel ?? t("editor.expandable.setting.save")}
            </Button>
          </footer>
        </form>
      </PopoverContent>
    </Popover>
  );
}
