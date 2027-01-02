import type { Range } from "@tiptap/core";
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import { t } from "@/utils/lang";

export interface SlashItem {
  group: string;
  label: string;
  hint?: string;
  submenu?: boolean;
  run(range: Range): void;
}

export function slashRenderer(choose: (item: SlashItem, range: Range) => void) {
  let menu: HTMLDivElement;
  let unmount: (() => void) | undefined;
  let buttons: HTMLButtonElement[] = [];
  let active = 0;

  function select(index: number) {
    buttons[active]?.setAttribute("aria-selected", "false");
    active = index;
    buttons[index]?.setAttribute("aria-selected", "true");
    const option = buttons[index];
    if (!option) return;
    if (!index) menu.scrollTop = 0;
    else if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
  }

  function update({ items, range }: SuggestionProps<SlashItem>) {
    menu.replaceChildren();
    if (!items.length) menu.textContent = t("slash.noResults");
    buttons = items.map((item, index) => {
      if (item.group !== items[index - 1]?.group) {
        const heading = document.createElement("div");
        heading.className = "px-2 py-1 text-xs font-medium text-muted-foreground";
        heading.textContent = item.group;
        menu.append(heading);
      }
      const option = document.createElement("button");
      option.type = "button";
      option.tabIndex = -1;
      option.setAttribute("role", "option");
      option.className = "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left aria-selected:bg-(--tool-selected) aria-selected:text-(--workspace-brand-ink)";
      const label = document.createElement("span");
      label.className = "truncate";
      label.textContent = item.label;
      option.append(label);
      if (item.hint) {
        const hint = document.createElement("kbd");
        hint.className = "text-xs opacity-80";
        hint.textContent = item.hint;
        option.append(hint);
      }
      option.onmousemove = () => { if (active !== index) select(index); };
      option.onmousedown = event => event.preventDefault();
      option.onclick = () => choose(item, range);
      menu.append(option);
      return option;
    });
    select(0);
  }

  return {
    onStart(props: SuggestionProps<SlashItem>) {
      menu = document.createElement("div");
      menu.className = "writing-context z-[9999] max-h-[min(320px,45vh)] min-w-[min(270px,90vw)] max-w-[min(350px,90vw)] overflow-y-auto overscroll-contain rounded-lg bg-popover p-1.5 text-[13px] text-popover-foreground";
      menu.dataset.guidePopup = "suggestion";
      menu.dataset.slashMenu = "";
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", t("diagram.commands"));
      update(props);
      unmount = props.mount(menu);
    },
    onUpdate: update,
    onKeyDown({ event }: SuggestionKeyDownProps) {
      if (event.isComposing || !buttons.length) return false;
      if (event.key === "ArrowDown") select((active + 1) % buttons.length);
      else if (event.key === "ArrowUp") select((active + buttons.length - 1) % buttons.length);
      else if (event.key === "Enter" || event.key === "Tab") buttons[active].click();
      else return false;
      event.preventDefault();
      return true;
    },
    onExit() {
      buttons = [];
      unmount?.();
      unmount = undefined;
    },
  };
}
