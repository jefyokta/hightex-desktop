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
    <div className="min-h-[29.7cm] w-[21cm] max-w-[calc(100vw-2.5rem)] rounded-md border border-border bg-card px-6 shadow-sm">
      <div className="mx-auto flex max-w-sm flex-col items-center gap-3 pt-[min(24vh,12rem)] text-center">
        {packageError ? (
          <div className="w-full max-w-xs space-y-3 rounded-xl border bg-card p-4 text-left shadow-sm">
            <div role="alert" className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                {t("category_page.open_failed")}
              </p>
              <p className="text-sm text-muted-foreground">
                {packageError.description}
              </p>
            </div>
            {packageError instanceof CategoryDesktopUpdateRequired
              ? <CategoryDesktopUpdateButton />
              : <Button size="sm" onClick={onRetry}>{t("dashboard.retry")}</Button>}
          </div>
        ) : packageProgress ? (
          <div className="w-full max-w-xs rounded-xl border bg-card p-4 shadow-sm">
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
