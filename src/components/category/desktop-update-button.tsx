import { Button } from "@/components/ui/button";
import { useAppUpdater } from "@/hooks/use-app-updater";
import { t } from "@/utils/lang";

export function CategoryDesktopUpdateButton() {
  const { canCheck, check, checking, status } = useAppUpdater();
  const message = () => {
    if (checking) return t("settings.updater.checking");
    switch (status?.status) {
      case "not-available": return t("settings.updater.up_to_date");
      case "disabled": return t("settings.updater.unavailable");
      case "error": return t("settings.updater.check_failed");
      case "available":
      case "downloading":
      case "downloaded":
      case "installing": return t("category_page.updater_main");
    }
  };
  return (
    <div className="space-y-1">
      <Button size="sm" variant="outline" disabled={!canCheck} onClick={() => void check()}>
        {t("settings.updater.check")}
      </Button>
      <p role="status" className="text-xs text-muted-foreground">{message()}</p>
    </div>
  );
}
