import { useRef } from "react";
import { ArrowRight, FileText } from "lucide-react";
import { Button } from "../ui/button";
import { useExpandableSidebar } from "@/hooks/use-expandable-sidebar";
import { useConfig } from "@/hooks/use-config";
import { t } from "@/utils/lang";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { EditorSettingsFields } from "@/components/settings/editor-settings-fields";
import { editorNotifications } from "@/editor/notifications";
import { useCurrentEditor } from "@/hooks/use-editor";
import { PaginationFeedback } from "./pagination-feedback";

type SettingModalProps = {
  open?: boolean;
  onClose?: () => void;
};

export const SettingModal: React.FC<SettingModalProps> = ({
  open = false,
  onClose = () => {},
}) => {
  const { config, saveConfig } = useConfig();
  const { editor } = useCurrentEditor();
  const sidebar = useExpandableSidebar();
  const openingDocument = useRef(false);

  const saveEditor = async (
    patch: Partial<ConfigShape["editor"]>,
  ): Promise<void> => {
    await saveConfig({ editor: patch });
    if (patch.aliasHint !== undefined)
      editorNotifications.dispatch("chapter:reload", {});
  };

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent
        className="has-scrollbar max-h-[85dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto p-5 sm:max-w-lg"
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (openingDocument.current) {
            openingDocument.current = false;
            document.querySelector<HTMLButtonElement>('[data-tour="editor-tab-setting"]')?.focus();
          } else if (editor && !editor.isDestroyed) editor.commands.focus();
        }}
      >
        <DialogHeader className="pr-7">
          <DialogTitle>{t("settings.editor.title")}</DialogTitle>
          <DialogDescription>{t("settings.editor.description")}</DialogDescription>
        </DialogHeader>
        <Button
          type="button"
          variant="outline"
          data-open-document-settings
          className="h-auto w-full min-w-0 justify-start gap-3 whitespace-normal p-3 text-left"
          onClick={() => {
            openingDocument.current = true;
            sidebar.setContent("setting");
            sidebar.setOpen(true);
            onClose();
          }}
        >
          <FileText className="shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{t("settings.editor.open_document")}</span>
            <span className="block text-xs font-normal text-muted-foreground">
              {t("settings.editor.document_hint")}
            </span>
          </span>
          <ArrowRight className="shrink-0" />
        </Button>
        <EditorSettingsFields
          value={config?.editor}
          onChange={saveEditor}
          paginationFeedback={<PaginationFeedback editor={editor} subtle />}
        />
      </DialogContent>
    </Dialog>
  );
};
