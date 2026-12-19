import { AlignLeft, ArrowUpDown, Columns3, Ellipsis, Grid2x2, Plus, Scan, Trash2 } from "lucide-react";
import type { ContextMenuItem } from "@/hooks/use-context-menu";
import { t } from "@/utils/lang";
import type { NodeActionItem, TableSection } from "./contracts";

const sections = {
  insert: Plus, select: Scan, align: AlignLeft, cell: Grid2x2,
  size: Columns3, move: ArrowUpDown, other: Ellipsis, remove: Trash2,
};

export function menuItems(actions: NodeActionItem[]): ContextMenuItem[] {
  const items: ContextMenuItem[] = actions.filter(action => !action.section && !action.danger);
  for (const id of Object.keys(sections) as TableSection[]) {
    const children = actions.filter(action => action.section === id);
    if (!children.length) continue;
    const Icon = sections[id];
    if (id === "remove") items.push({ type: "separator" });
    items.push({
      type: "group", id, label: t(`editor.tableTools.${id}`),
      icon: <Icon size={16} />, danger: id === "remove", children,
    });
  }
  const destructive = actions.filter(action => !action.section && action.danger);
  if (items.length && destructive.length) items.push({ type: "separator" });
  items.push(...destructive);
  return items;
}

/** Grips expose only their own axis. The selection dot acts on the selected cells. */
export function tableHandleItems(actions: NodeActionItem[], axis?: "row" | "column") {
  const items: ContextMenuItem[] = [];
  if (axis) {
    items.push(...actions.filter(action => action.section === "insert" && action.axis === axis));
    items.push({ type: "separator" });
  }
  items.push(...menuItems(actions.filter(action => action.section === "align" ||
    (axis && action.section === "move" && action.axis === axis))));
  items.push(...actions.filter(action => action.section === "cell" && !action.disabled));
  if (axis) {
    items.push({ type: "separator" });
    items.push(...actions.filter(action => action.section === "remove" && action.axis === axis));
  }
  return items;
}
