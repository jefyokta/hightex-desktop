import { askSelection, selectionMenuKey } from "@/editor/context-menu/selection-action";
import { editFormula } from "@/editor/extensions/math/request";
import { CellSelection } from "@tiptap/pm/tables";
import { t } from "@/utils/lang";
import { BubbleMenu as TiptapBubbleMenu } from "@tiptap/react/menus";
import {
  useEffect,
  useLayoutEffect,
  useState,
  type PropsWithChildren,
} from "react";
import {
  MessageSquareText,
  Bold,
  CodeXml,
  BookType,
  Italic,
  NotebookTextIcon,
  Sigma,
  SquareSigma,
} from "lucide-react";

import { AliasCreation } from "./bubbles/alias-creation";
import { evaluateSelection, selectionSource } from "@/editor/htx";
import { ToolbarButton } from "./toolbar-button";
import { useAppLanguage } from "@/hooks/use-app-language";
import { NoteCreation } from "./bubbles/note-creation";
import {
  selectionMathInfo,
  type MathTransformMode,
} from "@/editor/utils/transform-math";

const bubbleMenuOptions = { placement: "bottom" as const };

type TabsEntry = Record<
  string,
  {
    show(): boolean;
    component?: React.FC<BubbleMenuProps>;
  }
>;

const BubbleGroup = ({ children }: PropsWithChildren) => (
  <div className="selection-bubble-group">{children}</div>
);

const BubbleDivider = () => (
  <span aria-hidden className="selection-bubble-divider" />
);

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
        math: selectionMathInfo(editor.state),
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

  const applyMath = (mode: MathTransformMode) => {
    if (!selection?.math) return;
    if (editFormula(editor, { mode, latex: selection.math.latex })) setTab(null);
  };

  const mathUnavailable = t("editor.bubble.math_unavailable");

  return (
    <TiptapBubbleMenu
      editor={editor}
      pluginKey={selectionMenuKey}
      options={bubbleMenuOptions}
    >
      {selection && (
        <div
          data-editor-ui
          data-guide-popup="selection"
          className="writing-context selection-bubble relative font-sans text-foreground"
          onKeyDown={(event) => {
            if (event.key === "Escape" && tab) {
              event.preventDefault();
              event.stopPropagation();
              setTab(null);
            }
          }}
        >
          <div
            className="selection-bubble-bar"
            role="toolbar"
            aria-label={t("editor.bubble.toolbar")}
          >
            <BubbleGroup>
              <ToolbarButton
                onMouseDown={(event) => event.preventDefault()}
                title={t("editor.inline.toolbar_bold")}
                icon={Bold}
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              />

              <ToolbarButton
                onMouseDown={(event) => event.preventDefault()}
                title={t("editor.inline.toolbar_italic")}
                icon={Italic}
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              />
            </BubbleGroup>

            <BubbleDivider />

            <BubbleGroup>
              <ToolbarButton
                onMouseDown={(event) => event.preventDefault()}
                title={t("editor.bubble.alias")}
                icon={BookType}
                active={tab === "alias"}
                disabled={!tabs.alias.show()}
                onClick={() =>
                  setTab((current) => (current === "alias" ? null : "alias"))
                }
              />

              <ToolbarButton
                onMouseDown={(event) => event.preventDefault()}
                title={t("editor.bubble.note")}
                icon={NotebookTextIcon}
                active={tab === "note"}
                disabled={!tabs.note.show()}
                onClick={() =>
                  setTab((current) => (current === "note" ? null : "note"))
                }
              />
            </BubbleGroup>

            <BubbleDivider />

            <BubbleGroup>
              {askSelection.has(editor) && <ToolbarButton
                className="selection-ask w-auto gap-1 px-2 text-xs font-medium text-(--workspace-brand-text)"
                onMouseDown={event => event.preventDefault()}
                title={t("mcp.askSelection")}
                icon={MessageSquareText}
                onClick={() => askSelection.get(editor)?.()}
              ><span>{t("mcp.ask")}</span></ToolbarButton>}
              <ToolbarButton
                onMouseDown={event => event.preventDefault()}
                title={t("writing.evaluate")}
                icon={CodeXml}
                disabled={!editor.isEditable || !selectionSource(editor)}
                onClick={() => void evaluateSelection(editor)}
              />
              <ToolbarButton
                onMouseDown={(event) => event.preventDefault()}
                title={
                  selection.math
                    ? t("editor.bubble.math_inline")
                    : mathUnavailable
                }
                icon={Sigma}
                disabled={!selection.math}
                onClick={() => applyMath("inline")}
              />

              <ToolbarButton
                onMouseDown={(event) => event.preventDefault()}
                title={
                  selection.math
                    ? t("editor.bubble.math_block")
                    : mathUnavailable
                }
                icon={SquareSigma}
                disabled={!selection.math}
                onClick={() => applyMath("block")}
              />
            </BubbleGroup>
          </div>

          {ActiveComponent && (
            <div className="selection-bubble-panel">
              <ActiveComponent
                {...selection}
                editor={editor}
                onDone={() => setTab(null)}
              />
            </div>
          )}
        </div>
      )}
    </TiptapBubbleMenu>
  );
};
