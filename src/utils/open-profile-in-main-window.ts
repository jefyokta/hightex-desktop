import { editorWindows } from "@/workspaces/editor/windows";
import { toast } from "sonner";
import { t } from "@/utils/lang";

export async function openProfileInMainWindow() {
  try {
    await editorWindows.openProfile();
  } catch {
    toast.error(t("dashboard.action_failed"));
  }
}
