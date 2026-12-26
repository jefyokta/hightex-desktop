import { TextSelection } from "@tiptap/pm/state";
import { CodeXml, Trash2 } from "lucide-react";
import { evaluateSelection, selectionSource } from "@/editor/htx";
import { t } from "@/utils/lang";
import type { ContextMenuContext, NodeActionItem } from "../contracts";
import { NodeAction } from "../node-action";

export class DefaultNodeAction extends NodeAction {
  protected readonly nodeType = null;

  public items({ editor, target }: ContextMenuContext): NodeActionItem[] {
    return [
      ...(editor.isEditable && selectionSource(editor) ? [{
        key: "evaluate-htx",
        label: t("writing.evaluate"),
        icon: <CodeXml className="size-4" />,
        onClick: () => void evaluateSelection(editor),
      }] : []),
      {
        key: "delete-node",
        label: t("editor.context_menu.delete"),
        icon: <Trash2 className="size-4" />,
        danger: true,
        onClick: () => {
          const { selection } = editor.state;
          if (selection instanceof TextSelection && !selection.empty)
            editor.commands.deleteSelection();
          else target.delete(editor);
        },
      },
    ];
  }
}
