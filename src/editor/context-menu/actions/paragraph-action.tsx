import { closeHistory } from "@tiptap/pm/history";
import { IndentDecrease, IndentIncrease } from "lucide-react";
import { t } from "@/utils/lang";
import type { ContextMenuActionProvider, ContextMenuContext } from "../contracts";

export class ParagraphAction implements ContextMenuActionProvider {
  supports({ editor, target }: ContextMenuContext) {
    return editor.isEditable && target.node === editor.state.selection.$from.parent &&
      Boolean(editor.can().toggleParagraphIndent?.());
  }

  items({ editor }: ContextMenuContext) {
    const indented = editor.isActive("paragraph");
    const Icon = indented ? IndentDecrease : IndentIncrease;
    return [{
      key: "toggle-paragraph-indent",
      label: indented ? t("editor.context_menu.remove_indent") : t("editor.context_menu.add_indent"),
      icon: <Icon className="size-4" />,
      onClick: () => {
        // Keep a quick edit in the adjacent block out of this undo step.
        if (editor.chain().focus().toggleParagraphIndent().run())
          editor.view.dispatch(closeHistory(editor.state.tr));
      },
    }];
  }
}
