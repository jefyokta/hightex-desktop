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
import { Manager } from "@/editor/manager";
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

  const saveEditor = async (
    patch: Partial<ConfigShape["editor"]>,
  ): Promise<void> => {
    await saveConfig({ editor: patch });
    if (patch.aliasHint !== undefined)
      Manager.app.dispatch("chapter:reload", {});
  };

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent
        className="has-scrollbar max-h-[85dvh] overflow-y-auto p-6 sm:max-w-lg"
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (editor && !editor.isDestroyed) editor.commands.focus();
        }}
      >
        <DialogHeader className="pr-7">
          <DialogTitle>{t("settings.editor.title")}</DialogTitle>
          <DialogDescription>{t("settings.editor.description")}</DialogDescription>
        </DialogHeader>
        <EditorSettingsFields
          value={config?.editor}
          onChange={saveEditor}
          paginationFeedback={<PaginationFeedback editor={editor} />}
        />
      </DialogContent>
    </Dialog>
  );
};
