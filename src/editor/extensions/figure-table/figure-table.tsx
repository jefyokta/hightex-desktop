import { useAppLanguage } from "@/hooks/use-app-language";
import { NodeActionButton } from "@/editor/components/node-action-button";
import type { ChapterControlProps } from "@/editor/chapter/content-node-view";
import { Copy, Trash2 } from "lucide-react";
import { copyTableReference } from "./reference";
import { t } from "@/utils/lang";

export const FigureTableComponent: React.FC<ChapterControlProps> = ({
  node,
  deleteNode,
}) => {
  useAppLanguage();
  return (
    <NodeActionButton
      label={t("editor.inline.figure_table")}
      className="table-caption-actions -right-10"
      items={[
        { Icon: Copy, label: t("editor.inline.copy_reference"), onClick: () => copyTableReference(node.attrs.id) },
        { Icon: Trash2, label: t("editor.context_menu.delete_figure_table"), danger: true, onClick: deleteNode },
      ]}
    />
  );
};
