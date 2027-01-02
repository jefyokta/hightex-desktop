import type { LucideIcon } from "lucide-react";
import { CommandGroup, CommandItem, CommandShortcut } from "@/components/ui/command";
import { t } from "@/utils/lang";

export interface PaletteAction {
  id: string;
  label: string;
  icon: LucideIcon;
  keywords: string[];
  shortcut?: string;
  available(): boolean;
  run(): void;
}

// Session-only history contains command names, never search terms or document text.
let recent: string[] = [];

export function PaletteActions({ actions, searching, select }: {
  actions: PaletteAction[];
  searching: boolean;
  select(run: () => void): void;
}) {
  const enabled = actions.filter(action => action.available());
  const history = searching ? [] : recent.flatMap(id => enabled.filter(item => item.id === id));
  const others = enabled.filter(item => !history.includes(item));
  const item = (action: PaletteAction) => (
    <CommandItem key={action.id} value={"action-" + action.id}
      keywords={[action.label, ...action.keywords]}
      onSelect={() => select(() => {
        if (!action.available()) return;
        recent = [action.id, ...recent.filter(id => id !== action.id)].slice(0, 3);
        action.run();
      })}>
      <action.icon aria-hidden />
      {action.label}
      <CommandShortcut>{action.shortcut}</CommandShortcut>
    </CommandItem>
  );
  return (
    <>
      {!!history.length && <CommandGroup heading={t("editor.palette.recent")}>{history.map(item)}</CommandGroup>}
      {!!others.length && <CommandGroup heading={t("editor.palette.actions")}>{others.map(item)}</CommandGroup>}
    </>
  );
}
