import { CellSelection } from "@tiptap/pm/tables";
import { t } from "@/utils/lang";
import { BubbleMenu as TiptapBubbleMenu } from "@tiptap/react/menus";
import { useEffect, useLayoutEffect, useState } from "react";
import {
  Bold,
  BookType,
  Italic,
  NotebookTextIcon,
} from "lucide-react";

import { AliasCreation } from "./bubbles/alias-creation";
import { ToolbarButton } from "./toolbar-button";
import { useAppLanguage } from "@/hooks/use-app-language";
import { NoteCreation } from "./bubbles/note-creation";

const selectionMenuKey = "selectionBubbleMenu";

type TabsEntry = Record<
  string,
  {
    show(): boolean;
    component?: React.FC<BubbleMenuProps>;
  }
>;

export const BubbleMenu: React.FC<BubbleProps> = ({ editor }) => {
  useAppLanguage();
  const [selection, setSelection] = useState<SelectionInfo | null>(null);

  const [tab, setTab] = useState<string | null>(null);

  const tabs: TabsEntry = {
    alias: {
      show() {
        return Boolean(selection?.isSingleWord);
      },

      component: AliasCreation,
    },

    note: {
      show() {
        return true;
      },
      component: NoteCreation,
    },
  };

  useEffect(() => {
    const handleSelectionUpdate = () => {
      const { from, to } = editor.state.selection;

      if (from === to || editor.state.selection instanceof CellSelection) {
        setSelection(null);
        setTab(null);
        return;
      }

      const text = editor.state.doc.textBetween(from, to, " ");

      const before = editor.state.doc.textBetween(
        Math.max(0, from - 1),
        from,
        "",
      );

      const after = editor.state.doc.textBetween(
        to,
        Math.min(editor.state.doc.content.size, to + 1),
        "",
      );

      const isWordChar = (char: string) => /[\p{L}\p{N}_]/u.test(char);

      const isSingleWord =
        !isWordChar(before) && !isWordChar(after) && /^\S+$/.test(text);

      setSelection({
        text,
        from,
        to,
        isSingleWord,
      });
    };

    editor.on("selectionUpdate", handleSelectionUpdate);

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate);
    };
  }, [editor]);

  useEffect(() => {
    if (!tab || !tabs[tab]) {
      return;
    }

    if (!tabs[tab].show()) {
      setTab(null);
    }
  }, [selection, tab]);

  const ActiveComponent = tab && tabs[tab]?.show() ? tabs[tab].component : null;

  // Opening or closing a form changes the menu size without moving the selection.
  const hasSelection = selection !== null;
  useLayoutEffect(() => {
    if (hasSelection && !editor.isDestroyed) {
      editor.commands.setMeta(selectionMenuKey, "updatePosition");
    }
  }, [editor, hasSelection, tab]);

  return (
    <TiptapBubbleMenu editor={editor} pluginKey={selectionMenuKey}>
      {selection && (
        <div
          data-editor-ui
          data-guide-popup="selection"
          className="writing-context relative rounded-md font-sans text-foreground"
        >
          <div className="flex items-center gap-0.5 p-1">
            <ToolbarButton
              onMouseDown={event => event.preventDefault()}
              title={t("editor.bubble.alias")}
              icon={BookType}
              active={tab === "alias"}
              disabled={!tabs.alias.show()}
              onClick={() =>
                setTab((current) => (current === "alias" ? null : "alias"))
              }
            />

            <ToolbarButton
              onMouseDown={event => event.preventDefault()}
              title={t("editor.bubble.note")}
              icon={NotebookTextIcon}
              active={tab === "note"}
              disabled={!tabs.note.show()}
              onClick={() =>
                setTab((current) => (current === "note" ? null : "note"))
              }
            />

            <ToolbarButton
              onMouseDown={event => event.preventDefault()}
              title={t("editor.inline.toolbar_bold")}
              icon={Bold}
              active={editor.isActive("bold")}
              onClick={() => editor.chain().focus().toggleBold().run()}
            />

            <ToolbarButton
              onMouseDown={event => event.preventDefault()}
              title={t("editor.inline.toolbar_italic")}
              icon={Italic}
              active={editor.isActive("italic")}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            />
          </div>

          {ActiveComponent && (
            <div>
              <ActiveComponent {...selection} editor={editor} />
            </div>
          )}
        </div>
      )}
    </TiptapBubbleMenu>
  );
};
