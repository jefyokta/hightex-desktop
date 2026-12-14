import { useIPC } from "@/hooks/use-ipc";
import { toast } from "sonner";
import { CircleAlert, Loader2 } from "lucide-react";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { CategoryPackageTransfer } from "@/components/category/package-progress";
import { CategoryDesktopUpdateButton } from "@/components/category/desktop-update-button";
import { Button } from "@/components/ui/button";
import { CategoryDesktopUpdateRequired, type CategoryPackageUnavailable } from "@/exception/category-package-error";

export function LoadingDocument({
  sectionTitle,
  packageProgress,
  packageError,
  onRetry,
}: {
  sectionTitle?: string;
  packageProgress?: CategoryPackageProgress;
  packageError?: CategoryPackageUnavailable;
  onRetry?: () => void;
}) {
  useAppLanguage();
  return (
    <div className="writing-context min-h-[29.7cm] w-[21cm] max-w-[calc(100vw-2.5rem)] bg-card px-6">
      <div className="mx-auto flex max-w-sm flex-col items-center gap-3 pt-[min(24vh,12rem)] text-center">
        {packageError ? (
          <div data-ui-tone={packageError instanceof CategoryDesktopUpdateRequired ? "warning" : "danger"} className="w-full max-w-xs space-y-3 rounded-lg p-4 text-left">
            <div role="alert" className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                {t("category_page.open_failed")}
              </p>
              <p className="text-sm text-muted-foreground">
                {packageError.description}
              </p>
            </div>
            {packageError instanceof CategoryDesktopUpdateRequired
              ? <CategoryDesktopUpdateButton />
              : <Button size="sm" onClick={onRetry}>{t("dashboard.retry")}</Button>}
            {packageError.reason === "conflict" || packageError.reason === "older" ? (
              <Button size="sm" variant="outline" onClick={() => void useIPC("editor").editor
                .openWorkspaceSection("categories").catch(() => toast.error(t("dashboard.action_failed")))}>
                {t("category_page.open")}
              </Button>
            ) : null}
          </div>
        ) : packageProgress ? (
          <div className="w-full max-w-xs p-4">
            <CategoryPackageTransfer progress={packageProgress} />
          </div>
        ) : (
          <>
            <span className="grid size-10 place-items-center rounded-full bg-muted text-foreground">
              <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
            </span>
            <p role="status" className="text-sm font-medium">
              {t(sectionTitle ? "editor.inline.loading_section" : "editor.inline.loading_document")}
            </p>
          </>
        )}
        {sectionTitle && (
          <p className="max-w-full wrap-anywhere text-sm text-muted-foreground">{sectionTitle}</p>
        )}
      </div>
    </div>
  );
}
