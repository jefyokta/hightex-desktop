import {
  ArrowLeftIcon,
  CircleHelp,
  Bold,
  FileDown,
  FileText,
  LoaderCircle,
  Heading2,
  Heading3,
  Image,
  Italic,
  ListOrdered,
  Quote,
  Redo2,
  Sigma,
  Strikethrough,
  Underline,
  Undo2,
  Search,
  Settings,
  GitBranch,
} from "lucide-react";

import React, { type PropsWithChildren, useState } from "react";
import { useCurrentEditor } from "../../hooks/use-editor";
import { useExpandableSidebar } from "@/hooks/use-expandable-sidebar";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { activeTable } from "@/editor/extensions/table/interaction";
import { ToolbarButton as Button } from "./toolbar-button";
import { useEditorState } from "@tiptap/react";
import { TablePicker } from "./table-picker";
import { editFormula } from "@/editor/extensions/math/request";
import { useChapterStore } from "@/hooks/use-chapter";
import { SettingModal } from "./settings-modal";
import { DocumentSaveActions } from "./document-save-actions";
import { FormattingStrip } from "./formatting-strip";
import "@/css/editor-chrome.css";
import { ChapterTabs } from "./chapter-tabs";
import { useConfig } from "@/hooks/use-config";
import { useParams } from "react-router-dom";
import { ChapterNavigation } from "./chapter-navigation";
import { BranchManagerDialog } from "./branch-manager-dialog";
import type { useWriting } from "@/mcp/writing-control";
import { useDocumentPDFRequest } from "@/context/document-pdf-context";
import { PaginationStatus } from "./pagination-status";
import { CategoryEditorNavigation } from "@/editor/document/category-navigation";

export const NavBar: React.FC<{ writing?: ReturnType<typeof useWriting>; findReplace: React.ReactNode; onFind(): void; searching: boolean }> = ({
  writing, findReplace, onFind, searching,
}) => {
  useAppLanguage();
  const { editor } = useCurrentEditor();
  const navigation = (
    window as Window & {
      navigation?: { canGoBack: boolean; back: () => void };
    }
  ).navigation;
  const { chapter } = useChapterStore();
  const { config } = useConfig();
  const { id, version } = useParams();
  const tabs = config?.editor.chapterTabs && <ChapterTabs key={JSON.stringify([id, version])} />;
  const activeDocument = chapter?.document.ready
    ? chapter.document.getDocument()
    : undefined;
  const activeBranchName = activeDocument?.parentId
    ? activeDocument.branchName || activeDocument.title
    : undefined;
  const { open, content, setOpen, setContent } = useExpandableSidebar();
  const [openSetting, setOpenSetting] = useState(false);
  const [openBranchDialog, setOpenBranchDialog] = useState(false);
  const state = useEditorState({
    editor,
    selector: (ctx) => ({
      isBold: ctx.editor?.isActive("bold") ?? false,
      isItalic: ctx.editor?.isActive("italic") ?? false,
      isUnderline: ctx.editor?.isActive("underline") ?? false,
      isStrike: ctx.editor?.isActive("strike") ?? false,
      isOrderedList: ctx.editor?.isActive("orderedList") ?? false,
      isH2: ctx.editor?.isActive("heading", { level: 2 }) ?? false,
      isH3: ctx.editor?.isActive("heading", { level: 3 }) ?? false,
      isTable: ctx.editor?.isActive("figureTable") ?? false,
      isGrid: ctx.editor ? activeTable(ctx.editor.state)?.figure === null : false,
      isImage: ctx.editor?.isActive("imageFigure"),
      isMath: ctx.editor?.isActive("blockMath") ?? false,
      canUndo: ctx.editor?.can().undo() ?? false,
      canRedo: ctx.editor?.can().redo() ?? false,
    }),
  });

  const fileActions = (
    <div className="writing-tool-group writing-file-actions">
      {writing?.controls}
      <PaginationStatus editor={editor} />
      <DocumentPDFToolbarButton />
      <Button
        title={t("guide.replay")}
        icon={CircleHelp}
        onClick={() =>
          window.dispatchEvent(new Event("hightex:editor-guide"))
        }
      />
      <Button
        tour="editor-settings-trigger"
        title={t("editor.inline.toolbar_settings")}
        icon={Settings}
        onClick={() => {
          setOpenSetting(true);
        }}
      />
      {chapter && (
        <DocumentSaveActions editor={editor} chapter={chapter} />
      )}
    </div>
  );
  const settings = <SettingModal open={openSetting} onClose={() => setOpenSetting(false)} />;
  const navigationTools = (
    <ButtonGroup>
      <Button
        icon={ArrowLeftIcon}
        title={t("editor.inline.toolbar_back")}
        disabled={!navigation?.canGoBack}
        onClick={() => navigation?.back()}
      />
      <ChapterNavigation />
      {chapter && !chapter.getVersion() && CategoryEditorNavigation.sheetId(chapter) && (
        <Button
          title={t("editor.expandable.setting.title")}
          icon={FileText}
          active={open && content === "setting"}
          onClick={() => {
            setContent("setting");
            setOpen(!open || content !== "setting");
          }}
        />
      )}
    </ButtonGroup>
  );

  if (!editor || chapter?.frozen) {
    return (
      <>
        <div className="writing-tools">
          <div className="writing-tools-row writing-tools-readonly">
            {navigationTools}
            {fileActions}
          </div>
          {tabs}
        </div>
        {settings}
      </>
    );
  }

  return (
    <>
      <div className="writing-tools">
        <div className="writing-tools-row">
          {navigationTools}

          <FormattingStrip>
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
                className="flex h-8 max-w-40 items-center gap-1.5 rounded-md px-2 text-xs transition-colors"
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
                disabled={!state?.canUndo}
                onClick={() => editor.chain().focus().undo().run()}
              />
              <Button
                title={t("editor.inline.toolbar_redo")}
                icon={Redo2}
                disabled={!state?.canRedo}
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
                icon={ListOrdered}
                tour="editor-lists"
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
                active={state?.isMath}
                onClick={() => editFormula(editor, { mode: "block", latex: "" })}
              />
              <TablePicker editor={editor} grid active={state?.isGrid} />
              <TablePicker editor={editor} active={state?.isTable && !state?.isGrid} />
              <Button
                tour="editor-image"
                title={t("editor.inline.toolbar_image")}
                icon={Image}
                active={state?.isImage}
                onClick={() => editor.chain().focus().addFigureImage("").run()}
              />
            </ButtonGroup>

          </FormattingStrip>
          <ButtonGroup>
            <Button
              tour="editor-citation"
              active={open && content === "citation"}
              title={t("editor.inline.toolbar_citation")}
              icon={Quote}
              onClick={() => {
                setContent("citation");
                setOpen(!open || content !== "citation");
              }}
            />
            <Button
              icon={Search}
              tour="editor-search"
              title={t("editor.inline.toolbar_search_replace")}
              active={searching}
              aria-keyshortcuts="Control+F Meta+F"
              onClick={onFind}
            />
          </ButtonGroup>
          {fileActions}
        </div>
        {tabs}
        {findReplace}
      </div>
      {settings}
      {chapter && editor && (
        <BranchManagerDialog
          reviewWorkspace={writing?.reviewWorkspace}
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
      title={t("dashboard.export_pdf")}
      icon={request?.busy ? LoaderCircle : FileDown}
      aria-busy={Boolean(request?.busy)}
      disabled={!request?.available || request.busy}
      onClick={() => void request?.prepare("export")}
    />
  );
}

const ButtonGroup = ({ children }: PropsWithChildren) => (
  <div className="writing-tool-group">{children}</div>
);
