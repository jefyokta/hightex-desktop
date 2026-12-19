import type { Editor } from "@tiptap/core";
import { Copy, Trash2 } from "lucide-react";
import { t } from "@/utils/lang";
import { copyTableReference } from "../../extensions/figure-table/reference";
import { activeTable } from "../../extensions/table/interaction";
import type { ContextMenuContext, NodeActionItem } from "../contracts";
import { NodeAction } from "../node-action";

export class FigureTableAction extends NodeAction {
  protected readonly nodeType = "figureTable";

  public items({ editor }: ContextMenuContext): NodeActionItem[] {
    if (activeTable(editor.state)) return [];
    return figureActions(editor, editor.getAttributes(this.nodeType).id);
  }
}

export function figureActions(editor: Editor, id?: string, grouped = false): NodeActionItem[] {
  return [
    {
      section: grouped ? "other" : undefined,
      label: t("editor.inline.copy_reference"),
      icon: <Copy className="size-4" />,
      disabled: !id,
      onClick: () => { if (id) void copyTableReference(id); },
    },
    {
      section: grouped ? "remove" : undefined,
      key: "delete-node",
      label: t("editor.context_menu.delete_figure_table"),
      icon: <Trash2 className="size-4" />,
      danger: true,
      onClick: () => editor.commands.deleteNode("figureTable"),
    },
  ];
}
