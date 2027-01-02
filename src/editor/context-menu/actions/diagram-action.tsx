import { Download, Image, Workflow } from "lucide-react";
import { diagramViews, requestDiagram } from "@/editor/diagram/request";
import { reviewing } from "@/editor/review-state";
import { t } from "@/utils/lang";
import type { ContextMenuContext, NodeActionItem } from "../contracts";
import { NodeAction } from "../node-action";

export class DiagramAction extends NodeAction {
  protected readonly nodeType = "image";

  supports({ editor, target }: ContextMenuContext) {
    return editor.isEditable && !reviewing(editor) && !!target.find(this.nodeType);
  }

  items({ editor, target }: ContextMenuContext): NodeActionItem[] {
    const { node, position: pos } = target.find(this.nodeType)!;
    const view = editor.view.nodeDOM(pos);
    const diagram = view && diagramViews.get(view);
    if (!diagram || diagram.id !== node.attrs.src) return [];
    const items: NodeActionItem[] = [
      {
        label: t(diagram.missing ? "diagram.recover" : "diagram.edit"),
        icon: <Workflow className="size-4" />,
        onClick: () => void requestDiagram(editor, { pos }),
      },
      {
        label: t("diagram.download"),
        icon: <Download className="size-4" />,
        onClick: () => void requestDiagram(editor, { pos, action: "export" }),
      },
    ];
    if (!diagram.missing) items.push({
      label: t("diagram.detach"),
      icon: <Image className="size-4" />,
      onClick: () => void requestDiagram(editor, { pos, action: "detach" }),
    });
    return items;
  }
}
