import { editorClipboard } from "@/workspaces/editor/clipboard";
import { toast } from "sonner";
import { t } from "@/utils/lang";

export async function copyTableReference(id: string) {
  try {
    await editorClipboard.writeText(`@figureTable[${id}]`);
    toast.success(t("editor.inline.copy_reference"));
  } catch {
    toast.error(t("editor.tableTools.copyFailed"));
  }
}
