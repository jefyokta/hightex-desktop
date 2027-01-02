import {
  ArrowLeftIcon,
  CircleHelp,
  Bold,
  FileDown,
  Save,
  SaveAll,
  Table,
  FileText,
  LoaderCircle,
  Heading2,
  Heading3,
  Image,
  Network,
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
import { listenForPicker, replaceCommand, type InsertionTarget } from "@/editor/plugins/insertion";
import { ReferencePickerDialog } from "@/components/citation/reference-picker-dialog";
import { activeTable } from "@/editor/extensions/table/interaction";
import { ToolbarButton as Button } from "./toolbar-button";
import { useEditorState } from "@tiptap/react";
import { isMac } from "@/utils/is-mac";
import { useSaveDocument } from "@/hooks/use-save-document";
import { reviewing } from "@/editor/review-state";
import { getEditorChapter } from "@/editor/event";
import type { PaletteAction } from "./palette-actions";
import { TablePicker } from "./table-picker";
import { requestDiagram } from "@/editor/diagram/request";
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

export const NavBar: React.FC<{ writing?: ReturnType<typeof useWriting>; blockEdit(): boolean; findReplace: React.ReactNode; onFind(): void; searching: boolean }> = ({
  writing, blockEdit, findReplace, onFind, searching,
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
  const [citationTarget, setCitationTarget] = useState<InsertionTarget>();
  React.useEffect(() => {
    if (editor) return listenForPicker(editor, "citation", setCitationTarget);
  }, [editor]);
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

  const files = useSaveDocument(editor, chapter ?? null);
  const pdf = useDocumentPDFRequest();
  const table = React.useRef<HTMLButtonElement>(null);
  const ready = () => !!chapter?.document.ready;
  const writable = () => ready() && !chapter?.frozen && !chapter?.getVersion() &&
    !!editor && !editor.isDestroyed && editor.isEditable && !reviewing(editor) &&
    getEditorChapter(editor) === chapter && !editor.view.composing;
  const canSave = () => ready() && !files.state.saving;
  const canExport = () => !!pdf?.available && !pdf.busy;
  const exportPDF = () => void pdf?.prepare("export");
  const settingsDialog = () => setOpenSetting(true);
  const insertImage = () => editor?.chain().focus().addFigureImage("").run();
  const insertDiagram = () => editor && void requestDiagram(editor);
  const insertMath = () => editor && editFormula(editor, { mode: "block", latex: "" });
  const citations = (show: boolean) => {
    setContent("citation");
    setOpen(show);
  };
  const mod = isMac ? "⌘" : "Ctrl+";
  const actions: PaletteAction[] = [
    { id: "diagram", label: t("diagram.insert"), icon: Network, keywords: ["mermaid", "flowchart", "bagan"],
      available: () => writable() && !!editor?.schema.nodes.imageFigure, run: insertDiagram },
    { id: "image", label: t("editor.inline.toolbar_image"), icon: Image, keywords: ["gambar", "image", "foto"],
      available: () => writable() && !!editor?.schema.nodes.imageFigure, run: insertImage },
    { id: "table", label: t("editor.inline.toolbar_table"), icon: Table, keywords: ["tabel", "table"],
      available: () => writable() && !!editor?.schema.nodes.figureTable,
      run: () => {
        table.current?.scrollIntoView({ block: "nearest", inline: "center" });
        table.current?.click();
      } },
    { id: "math", label: t("editor.inline.toolbar_math"), icon: Sigma, keywords: ["rumus", "formula", "math", "latex"],
      available: () => writable() && !!editor?.schema.nodes.blockMath, run: insertMath },
    { id: "citation", label: t("editor.inline.toolbar_citation"), icon: Quote, keywords: ["sitasi", "citation", "referensi", "bibtex"],
      available: writable, run: () => citations(true) },
    { id: "find", label: t("editor.inline.toolbar_search_replace"), icon: Search, keywords: ["cari", "ganti", "find", "replace"],
      available: () => !!editor && !editor.isDestroyed && !chapter?.frozen, shortcut: mod + "F", run: onFind },
    { id: "settings", label: t("editor.inline.toolbar_settings"), icon: Settings, keywords: ["pengaturan", "settings"],
      available: ready, run: settingsDialog },
    { id: "save", label: t("editor.save.action"), icon: Save, keywords: ["simpan", "save"],
      available: canSave, shortcut: mod + "S", run: () => void files.save() },
    { id: "save-as", label: t("editor.save.as"), icon: SaveAll, keywords: ["simpan sebagai", "save as"],
      available: canSave, shortcut: isMac ? "⇧⌘S" : "Ctrl+Shift+S", run: () => void files.save("save-as") },
    { id: "pdf", label: t("dashboard.export_pdf"), icon: FileDown, keywords: ["ekspor", "export", "pdf"],
      available: canExport, run: exportPDF },
  ];

  // Keep the MCP panels mounted when the formatting controls disappear between chapters.
  const fileActions = (
    <div key="file-actions" className="writing-tool-group writing-file-actions">
      {writing?.controls}
      <PaginationStatus editor={editor} />
      <Button
        ref={pdf?.exportButton}
        tour="editor-pdf"
        data-editor-pdf-export
        title={t("dashboard.export_pdf")}
        icon={pdf?.busy ? LoaderCircle : FileDown}
        aria-busy={Boolean(pdf?.busy)}
        disabled={!canExport()}
        onClick={exportPDF}
      />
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
        onClick={settingsDialog}
      />
      {chapter && (
        <DocumentSaveActions controller={files} editor={editor} chapter={chapter} />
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
      <ChapterNavigation actions={actions} />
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

          <FormattingStrip blockEdit={blockEdit}>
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
                onClick={insertMath}
              />
              <TablePicker editor={editor} grid active={state?.isGrid} />
              <TablePicker trigger={table} editor={editor} active={state?.isTable && !state?.isGrid} />
              {editor.schema.nodes.imageFigure && !chapter?.getVersion() && (
                <Button
                  title={t("diagram.insert")}
                  icon={Network}
                  onClick={insertDiagram}
                />
              )}
              <Button
                tour="editor-image"
                title={t("editor.inline.toolbar_image")}
                icon={Image}
                active={state?.isImage}
                onClick={insertImage}
              />
            </ButtonGroup>

          </FormattingStrip>
          <ButtonGroup>
            <Button
              tour="editor-citation"
              active={open && content === "citation"}
              title={t("editor.inline.toolbar_citation")}
              icon={Quote}
              onClick={() => citations(!open || content !== "citation")}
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
      {citationTarget && citationTarget.editor === editor && (
        <ReferencePickerDialog
          open
          onOpenChange={open => {
            if (!open) {
              setCitationTarget(undefined);
              if (!editor.isDestroyed) editor.commands.focus();
            }
          }}
          onChoose={key => {
            if (citationTarget.current()) {
              replaceCommand(editor, citationTarget.range)
                .insertContent({ type: "cite", attrs: { cite: key, citeA: false } }).run();
            }
            setCitationTarget(undefined);
          }}
        />
      )}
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

const ButtonGroup = ({ children }: PropsWithChildren) => (
  <div className="writing-tool-group">{children}</div>
);
