import { useRef, useState } from "react";
import {
  ChevronDown,
  Files,
  FolderOpen,
  History,
  RefreshCw,
  Save,
  SaveAll,
} from "lucide-react";
import type { Editor } from "@tiptap/core";
import type { Chapter } from "@/editor/chapter";
import { LocalSaveStatus } from "./local-save-status";
import type { useSaveDocument } from "@/hooks/use-save-document";
import { useAppLanguage } from "@/hooks/use-app-language";
import { isMac } from "@/utils/is-mac";
import { t } from "@/utils/lang";
import { ToolbarButton } from "./toolbar-button";
import { DocumentFileStatus, describeSaveState } from "./document-file-status";
import { RecoveryDialog } from "../local/recovery-dialog";
import { DocumentVersionSummary } from "./document-version-summary";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

export function DocumentSaveActions({
  editor,
  chapter,
  controller,
}: {
  controller: ReturnType<typeof useSaveDocument>;
  editor: Editor | null;
  chapter: Chapter;
}) {
  useAppLanguage();
  const { save, reload, refresh, locate, reveal, state } = controller;
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const presentation = describeSaveState(state);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const [menuOffset, setMenuOffset] = useState(10);

  const prepareMenu = (open: boolean) => {
    if (!open) return;
    // The formatting strip wraps below Save in compact windows.
    const trigger = menuTrigger.current;
    const toolbar = trigger?.closest(".writing-tools-row");
    if (trigger && toolbar) {
      const gap =
        toolbar.getBoundingClientRect().bottom - trigger.getBoundingClientRect().bottom;
      setMenuOffset(Math.max(10, gap + 6));
    }
    void refresh();
  };

  return (
    <>
      <LocalSaveStatus chapter={chapter} />
      <div
        data-writing-save
        data-ui-tone={presentation.tone}
        className="flex items-center"
      >
        <ToolbarButton
          icon={presentation.icon}
          tour="editor-save"
          className="writing-save-button"
          title={`${t("editor.save.idle")} · ${presentation.label}`}
          aria-busy={state.saving}
          aria-keyshortcuts="Control+S Meta+S"
          disabled={state.saving}
          onClick={() => void save()}
        >
          <span className="writing-save-label">
            {state.saving ? presentation.label : t(state.error ? "editor.save.retry" : "editor.save.action")}
          </span>
        </ToolbarButton>
        <DropdownMenu onOpenChange={prepareMenu}>
          <DropdownMenuTrigger asChild>
            <ToolbarButton
              ref={menuTrigger}
              icon={ChevronDown}
              className="w-5"
              tour="editor-save-menu"
              title={t("editor.save.options")}
              disabled={state.saving}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            data-writing-file-menu
            align="end"
            sideOffset={menuOffset}
            collisionPadding={12}
            className="w-80 p-1.5"
          >
            <DocumentFileStatus state={state} presentation={presentation} />
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void save()}>
              <Save /> {t("editor.save.action")}
              <DropdownMenuShortcut>
                {isMac ? "⌘S" : "Ctrl+S"}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void save("save-as")}>
              <SaveAll /> {t("editor.save.as")}
              <DropdownMenuShortcut>
                {isMac ? "⇧⌘S" : "Ctrl+Shift+S"}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!state.path || state.missing}
              onSelect={() => void reveal()}
            >
              <FolderOpen /> {t("editor.save.reveal")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void locate()}>
              <FolderOpen /> {t("open_file.locate_source")}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!state.path || state.missing}
              onSelect={() => void reload()}
            >
              <RefreshCw /> {t("editor.save.reload")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setVersionsOpen(true)}>
              <Files /> {t("document_versions.title")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setRecoveryOpen(true)}>
              <History /> {t("recovery.title")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <RecoveryDialog
        open={recoveryOpen}
        onOpenChange={setRecoveryOpen}
        sourceDocumentId={chapter.document.id}
      />
      {versionsOpen && (
        <DocumentVersionSummary
          key={chapter.getId()}
          open={versionsOpen}
          onOpenChange={setVersionsOpen}
          editor={editor}
          chapter={chapter}
          state={state}
          onSave={() => void save()}
        />
      )}
    </>
  );
}
