import {
  ArrowLeftIcon,
  CircleHelp,
  Bold,
  DownloadCloudIcon,
  Heading2,
  Heading3,
  Heading4,
  Image,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Sigma,
  Strikethrough,
  Table,
  Underline,
  Undo2,
  Search,
  Settings,
  GitBranch,
} from "lucide-react";

import React, { type PropsWithChildren, useState } from "react";
import { useCurrentEditor } from "../../hooks/use-editor";
import { useExpandableSidebar } from "@/hooks/use-expandable-sidebar";
import { t } from "@/utils/lang";
import { createFigureTable } from "@/editor/utils/create-figure-table";
import { ToolbarButton as Button } from "./toolbar-button";
import { useEditorState } from "@tiptap/react";
import { createTable } from "@tiptap/extension-table";
import { createMathBlock } from "@/editor/utils/create-math-block";
import { useChapterStore } from "@/hooks/use-chapter";
import { SettingModal } from "./settings-modal";
import { DocumentSaveActions } from "./document-save-actions";
import { ChapterNavigation } from "./chapter-navigation";
import { BranchManagerDialog } from "./branch-manager-dialog";
import { useDocumentPDFRequest } from "@/context/document-pdf-context";
import { PaginationStatus } from "./pagination-status";
import { CategoryEditorNavigation } from "@/editor/document/category-navigation";

export const NavBar: React.FC = () => {
  const { editor } = useCurrentEditor();
  const navigation = (
    window as Window & {
      navigation?: { canGoBack: boolean; back: () => void };
    }
  ).navigation;
  const { chapter } = useChapterStore();
  const activeDocument = chapter?.document.ready
    ? chapter.document.getDocument()
    : undefined;
  const activeBranchName = activeDocument?.parentId
    ? activeDocument.branchName || activeDocument.title
    : undefined;
  const { setOpen, setContent } = useExpandableSidebar();
  const [openSetting, setOpenSetting] = useState(false);
  const [openBranchDialog, setOpenBranchDialog] = useState(false);
  const state = useEditorState({
    editor,
    selector: (ctx) => ({
      isBold: ctx.editor?.isActive("bold") ?? false,
      isItalic: ctx.editor?.isActive("italic") ?? false,
      isUnderline: ctx.editor?.isActive("underline") ?? false,
      isStrike: ctx.editor?.isActive("strike") ?? false,
      isBulletList: ctx.editor?.isActive("bulletList") ?? false,
      isOrderedList: ctx.editor?.isActive("orderedList") ?? false,
      isH2: ctx.editor?.isActive("heading", { level: 2 }) ?? false,
      isH3: ctx.editor?.isActive("heading", { level: 3 }) ?? false,
      isH4: ctx.editor?.isActive("heading", { level: 4 }) ?? false,
      isTable: ctx.editor?.isActive("figureTable") ?? false,
      isGrid: ctx.editor?.isActive("grid") ?? false,
      isImage: ctx.editor?.isActive("imageFigure"),
      isMath: ctx.editor?.isActive("blockMath") ?? false,
    }),
  });

  if (!editor || chapter?.frozen) {
    return (
      <div className="sticky top-0 z-50 mx-auto flex w-fit items-center rounded-xl bg-white/80 p-1 backdrop-blur dark:bg-neutral-900/70">
        <ChapterNavigation />
        {chapter && !chapter.getVersion() && CategoryEditorNavigation.sheetId(chapter) && (
          <Button
            title={t("editor.expandable.setting.title")}
            icon={Settings}
            onClick={() => {
              setContent("setting");
              setOpen(true);
            }}
          />
        )}
        <PaginationStatus editor={editor} />
        <DocumentPDFToolbarButton />
        {chapter && <DocumentSaveActions editor={editor} chapter={chapter} />}
        <Button
          title={t("guide.replay")}
          icon={CircleHelp}
          onClick={() =>
            window.dispatchEvent(new Event("hightex:editor-guide"))
          }
        />
      </div>
    );
  }

  return (
    <>
      <div
        className="
      sticky top-0 z-50 max-w-max mx-auto
      bg-white/80 dark:bg-neutral-900/70
      backdrop-blur
      border-b border-neutral-200 dark:border-neutral-800
      rounded-xl
    "
      >
        <div className="flex justify-center">
          <div className="flex items-center gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap max-w-full">
            <ButtonGroup>
              <Button
                icon={ArrowLeftIcon}
                title={t("editor.inline.toolbar_back")}
                disabled={!navigation?.canGoBack}
                spinnable={false}
                onClick={() => {
                  navigation?.back();
                }}
              />
              <ChapterNavigation />
            </ButtonGroup>

            <div
              data-tour="editor-formatting"
              className="flex items-center gap-1"
            >
              <ButtonGroup>
                <button
                  type="button"
                  title={
                    activeBranchName
                      ? t("editor.branches.active", { name: activeBranchName })
                      : t("editor.branches.title")
                  }
                  aria-label={
                    activeBranchName
                      ? t("editor.branches.active", { name: activeBranchName })
                      : t("editor.branches.title")
                  }
                  data-tour="branch-manager-trigger"
                  className="flex h-8 max-w-40 items-center gap-1.5 rounded-md px-2 text-xs text-neutral-700 transition hover:bg-neutral-200 dark:text-neutral-200 dark:hover:bg-neutral-700"
                  onClick={() => setOpenBranchDialog(true)}
                >
                  <GitBranch className="size-3.5 shrink-0" />
                  {activeBranchName && (
                    <span className="truncate">{activeBranchName}</span>
                  )}
                </button>
                <Button
                  title={t("editor.inline.toolbar_undo")}
                  icon={Undo2}
                  onClick={() => editor.chain().focus().undo().run()}
                />
                <Button
                  title={t("editor.inline.toolbar_redo")}
                  icon={Redo2}
                  onClick={() => editor.chain().focus().redo().run()}
                />
              </ButtonGroup>

              <ButtonGroup>
                <Button
                  tour="editor-headings"
                  title={t("editor.inline.toolbar_heading_2")}
                  icon={Heading2}
                  active={state?.isH2}
                  onClick={() =>
                    editor.chain().focus().setHeading({ level: 2 }).run()
                  }
                />
                <Button
                  title={t("editor.inline.toolbar_heading_3")}
                  icon={Heading3}
                  active={state?.isH3}
                  onClick={() =>
                    editor.chain().focus().setHeading({ level: 3 }).run()
                  }
                />
                <Button
                  title={t("editor.inline.toolbar_heading_4")}
                  icon={Heading4}
                  active={state?.isH4}
                  onClick={() =>
                    editor.chain().focus().setHeading({ level: 4 }).run()
                  }
                />
              </ButtonGroup>

              <ButtonGroup>
                <Button
                  icon={Bold}
                  tour="editor-bold"
                  title={t("editor.inline.toolbar_bold")}
                  active={state?.isBold}
                  onClick={() => editor.chain().focus().toggleBold().run()}
                />
                <Button
                  icon={Italic}
                  tour="editor-italic"
                  title={t("editor.inline.toolbar_italic")}
                  active={state?.isItalic}
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                />
                <Button
                  icon={Underline}
                  title={t("editor.inline.toolbar_underline")}
                  active={state?.isUnderline}
                  onClick={() => editor.chain().focus().toggleUnderline().run()}
                />
                <Button
                  icon={Strikethrough}
                  title={t("editor.inline.toolbar_strike")}
                  active={state?.isStrike}
                  onClick={() => editor.chain().focus().toggleStrike().run()}
                />
              </ButtonGroup>

              <ButtonGroup>
                <Button
                  icon={List}
                  tour="editor-lists"
                  title={t("editor.inline.toolbar_bullet_list")}
                  active={state?.isBulletList}
                  onClick={() =>
                    editor.chain().focus().toggleBulletList().run()
                  }
                />
                <Button
                  icon={ListOrdered}
                  title={t("editor.inline.toolbar_ordered_list")}
                  active={state?.isOrderedList}
                  onClick={() =>
                    editor.chain().focus().toggleOrderedList().run()
                  }
                />
              </ButtonGroup>

              <ButtonGroup>
                <Button
                  tour="editor-math"
                  title={t("editor.inline.toolbar_math")}
                  icon={Sigma}
                  active={state?.isGrid}
                  onClick={() =>
                    editor
                      .chain()
                      ?.focus()
                      .insertContent(createMathBlock())
                      .run()
                  }
                />
                <Button
                  tour="editor-grid"
                  title={t("editor.inline.toolbar_grid")}
                  icon={Table}
                  active={state?.isGrid}
                  onClick={() =>
                    editor
                      .chain()
                      ?.focus()
                      .insertContent(createTable(editor.schema, 3, 3, false))
                      .run()
                  }
                />
                <Button
                  tour="editor-table"
                  title={t("editor.inline.toolbar_table")}
                  icon={Table}
                  active={state?.isTable}
                  onClick={() =>
                    editor
                      .chain()
                      ?.focus()
                      .insertContent(createFigureTable())
                      .run()
                  }
                />
                <Button
                  tour="editor-image"
                  title={t("editor.inline.toolbar_image")}
                  icon={Image}
                  active={state?.isImage}
                  onClick={() => editor.chain().focus().addFigureImage("").run()}
                />
              </ButtonGroup>

              <ButtonGroup>
                <Button
                  tour="editor-citation"
                  title={t("editor.inline.toolbar_citation")}
                  icon={Quote}
                  onClick={() => {
                    setContent("citation");
                    setOpen(true);
                  }}
                />
                <Button
                  icon={Search}
                  tour="editor-search"
                  title={t("editor.inline.toolbar_search_replace")}
                  onClick={() => {
                    window.dispatchEvent(
                      new KeyboardEvent("keydown", {
                        key: "f",
                        ctrlKey: true,
                        bubbles: true,
                      }),
                    );
                  }}
                />
                <PaginationStatus editor={editor} />
                <DocumentPDFToolbarButton />
              </ButtonGroup>
              <ButtonGroup>
                <Button
                  title={t("guide.replay")}
                  icon={CircleHelp}
                  onClick={() =>
                    window.dispatchEvent(new Event("hightex:editor-guide"))
                  }
                />
                {chapter && (
                  <DocumentSaveActions editor={editor} chapter={chapter} />
                )}

                <Button
                  tour="editor-settings-trigger"
                  title={t("editor.inline.toolbar_settings")}
                  icon={Settings}
                  onClick={() => {
                    setOpenSetting(true);
                  }}
                ></Button>
              </ButtonGroup>
            </div>
          </div>
        </div>
      </div>
      <SettingModal open={openSetting} onClose={() => setOpenSetting(false)} />
      {chapter && editor && (
        <BranchManagerDialog
          open={openBranchDialog}
          onOpenChange={setOpenBranchDialog}
          editor={editor}
          chapter={chapter}
        />
      )}
    </>
  );
};

function DocumentPDFToolbarButton() {
  const request = useDocumentPDFRequest();
  return (
    <Button
      ref={request?.exportButton}
      tour="editor-pdf"
      data-editor-pdf-export
      title={t("common.export")}
      icon={DownloadCloudIcon}
      disabled={!request?.available || request.busy}
      spinnable={false}
      onClick={() => void request?.prepare("export")}
    />
  );
}

const ButtonGroup: React.FC<PropsWithChildren & { className?: string }> = ({
  children,
  className,
}) => {
  return (
    <div
      className={`
        flex items-center gap-0
        bg-neutral-100 dark:bg-neutral-800
        rounded-lg
        overflow-hidden
        ${className ?? ""}
      `}
    >
      {children}
    </div>
  );
};
