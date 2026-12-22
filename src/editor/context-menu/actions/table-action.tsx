import type { Editor } from "@tiptap/core";
import { CellSelection, deleteCellSelection } from "@tiptap/pm/tables";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDown, ArrowLeft, ArrowRight, ArrowUp,
  Columns2, Columns3, Eraser, Grid2x2X, Merge, Rows2, Scan, Split, Square,
  Wrench, BetweenHorizontalStart, BetweenHorizontalEnd, BetweenVerticalStart,
  BetweenVerticalEnd, type LucideIcon,
} from "lucide-react";
import { t } from "@/utils/lang";
import {
  activeTable, canJustifyCell, insertTablePart, moveRestriction, moveTablePart, selectTablePart,
  type ActiveTable, type TableAxis,
} from "../../extensions/table/interaction";
import type { ContextMenuContext, NodeActionItem, TableSection } from "../contracts";
import { figureActions } from "./figure-table-action";
import { targetCell } from "../target";
import { NodeAction } from "../node-action";

function cellTools(editor: Editor, area: ActiveTable) {
  const { selection, doc } = editor.state;
  const alignments = new Set<string>();
  const bodyAlignments = new Set<string>();
  const collect = (node: typeof doc) => {
    alignments.add(node.attrs.align);
    if (canJustifyCell(node)) bodyAlignments.add(node.attrs.align);
  };
  if (selection instanceof CellSelection) selection.forEachCell(collect);
  else collect(doc.nodeAt(area.cell)!);
  const active = (value: string) => alignments.size === 1 && alignments.has(value);
  return [
    { section: "align", Icon: AlignLeft, label: t("editor.context_menu.align_left"),
      active: active("left"), onClick: () => editor.commands.setCellAlignmentLeft() },
    { section: "align", Icon: AlignCenter, label: t("editor.context_menu.align_center"),
      active: active("center"), onClick: () => editor.commands.setCellAlignmentCenter() },
    { section: "align", Icon: AlignRight, label: t("editor.context_menu.align_right"),
      active: active("right"), onClick: () => editor.commands.setCellAlignmentRight() },
    ...(bodyAlignments.size ? [{
      section: "align" as const, Icon: AlignJustify, label: t("editor.context_menu.align_justify"),
      active: bodyAlignments.size === 1 && bodyAlignments.has("justify"),
      onClick: () => editor.commands.setCellAlignmentJustify(),
    }] : []),
    { section: "cell", Icon: Merge, label: t("editor.context_menu.merge_cells"),
      disabled: !editor.can().mergeCells(), onClick: () => editor.commands.mergeCells() },
    { section: "cell", Icon: Split, label: t("editor.context_menu.split_cell"),
      disabled: !editor.can().splitCell(), onClick: () => editor.commands.splitCell() },
  ] as const;
}

export function tableActions(editor: Editor, area: ActiveTable, cell = area.cell) {
  const { pos, top, bottom, left, right, map } = area;
  const clicked = map.findCell(cell - area.tableStart);
  const actions: NodeActionItem[] = [];
  const add = (section: TableSection, Icon: LucideIcon, label: string,
    onClick: () => void, options: Partial<Pick<NodeActionItem, "disabled" | "reason" | "axis" | "active">> = {}) => {
    actions.push({ section, label, icon: <Icon size={16} />, onClick,
      danger: section === "remove", ...options });
  };
  const insert = (axis: TableAxis, index: number, Icon: LucideIcon, label: string) =>
    add("insert", Icon, label, () => insertTablePart(editor, pos, axis, index), { axis });
  insert("row", top, BetweenHorizontalStart, t("editor.tableTools.above"));
  insert("row", bottom, BetweenHorizontalEnd, t("editor.tableTools.below"));
  insert("column", left, BetweenVerticalStart, t("editor.tableTools.before"));
  insert("column", right, BetweenVerticalEnd, t("editor.tableTools.after"));
  add("select", Square, t("editor.tableTools.cell"), () => selectTablePart(editor, pos, "cell", cell));
  add("select", Rows2, t("editor.tableTools.row"), () => selectTablePart(editor, pos, "row", clicked.top));
  add("select", Columns2, t("editor.tableTools.column"), () => selectTablePart(editor, pos, "column", clicked.left));
  add("select", Scan, t(area.figure ? "editor.tableTools.whole" : "editor.tableTools.allGrid"),
    () => selectTablePart(editor, pos, "table", 0));
  for (const { Icon, ...tool } of cellTools(editor, area))
    actions.push({ ...tool, icon: <Icon size={16} /> });
  add("cell", Eraser, t("editor.tableTools.clear"), () => {
    if (!(editor.state.selection instanceof CellSelection))
      selectTablePart(editor, pos, "cell", cell);
    deleteCellSelection(editor.state, editor.view.dispatch);
  });
  add("size", Columns3, t("editor.tableTools.equal"), () => editor.commands.distributeColumns(),
    { disabled: !editor.can().distributeColumns() });
  add("size", Columns2, t("editor.context_menu.apply_cell_width_to_all"),
    () => editor.commands.applyCellWidthToTable(cell), { disabled: !editor.can().applyCellWidthToTable(cell) });
  for (const [axis, delta, Icon, key] of [
    ["row", -1, ArrowUp, "up"], ["row", 1, ArrowDown, "down"],
    ["column", -1, ArrowLeft, "left"], ["column", 1, ArrowRight, "right"],
  ] as const) {
    const reason = moveRestriction(area, axis, delta);
    add("move", Icon, t(`editor.tableTools.${key}`), () => moveTablePart(editor, axis, delta),
      { axis, disabled: !!reason, reason: reason ? t(`editor.tableTools.${reason}`) : undefined });
  }
  add("other", Wrench, t("editor.context_menu.fix_table"), () => editor.commands.fixTables());
  add("remove", Rows2, t("editor.context_menu.delete_row"), () => editor.commands.deleteRow(),
    { axis: "row", disabled: bottom - top === map.height || !editor.can().deleteRow() });
  add("remove", Columns2, t("editor.context_menu.delete_column"), () => editor.commands.deleteColumn(),
    { axis: "column", disabled: right - left === map.width || !editor.can().deleteColumn() });
  if (area.figure) actions.push(...figureActions(editor, area.figure.attrs.id, true));
  else actions.push({ ...deleteGrid(editor), section: "remove" });
  return actions;
}

function deleteGrid(editor: Editor): NodeActionItem {
  return {
    key: "delete-node", label: t("editor.context_menu.delete_grid"),
    icon: <Grid2x2X size={16} />, danger: true, onClick: () => editor.commands.deleteTable(),
  };
}

export class TableAction extends NodeAction {
  protected readonly nodeType = "table";

  public items({ editor, target }: ContextMenuContext): NodeActionItem[] {
    const area = activeTable(editor.state);
    if (area) {
      const cell = targetCell(target);
      const inside = cell && editor.state.doc.resolve(cell.position).before(-1) === area.pos;
      return tableActions(editor, area, inside ? cell.position : area.cell);
    }
    return editor.isActive("figureTable") ? [] : [deleteGrid(editor)];
  }
}
