import { Button } from "@/components/ui/button";
import { useAppUpdater } from "@/hooks/use-app-updater";
import { t } from "@/utils/lang";

export function CategoryDesktopUpdateButton() {
  const { canCheck, check } = useAppUpdater();
  return (
    <Button size="sm" variant="outline" disabled={!canCheck} onClick={check}>
      {t("settings.updater.check")}
    </Button>
  );
}
