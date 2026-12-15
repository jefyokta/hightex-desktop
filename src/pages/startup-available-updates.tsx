import { useEffect, useState } from "react";
import {
  ArrowRight,
  Download,
  FolderSync,
  Loader2,
  RefreshCcw,
  RotateCw,
} from "lucide-react";
import { SplashViewport } from "@/components/splash/viewport";
import { CategoryPackageTransfer } from "@/components/category/package-progress";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useAppUpdater } from "@/hooks/use-app-updater";
import { useIPC } from "@/hooks/use-ipc";
import { CategoryDesktopVersion } from "@/document-engine/category/desktop-version";
import HighTexLogo from "@/assets/icons/hightex";
import { t } from "@/utils/lang";
import type { StartupUpdateAvailability } from "@/hooks/use-splash-startup";
import { isMac } from "@/utils/is-mac";

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

export function StartupAvailableUpdates({
  availability,
  appVersion,
  onContinue,
}: {
  availability: StartupUpdateAvailability;
  appVersion: string;
  onContinue(): void;
}) {
  const updater = useAppUpdater();
  const appStatus = updater.status ?? availability.app;
  const [categoryUpdates, setCategoryUpdates] = useState(
    availability.categories ?? [],
  );
  const categoryCheckFailed = availability.categories === null;
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryProgress, setCategoryProgress] =
    useState<CategoryPackageProgress>();
  const [categoryError, setCategoryError] = useState("");
  const [appError, setAppError] = useState("");
  const [checkingApp, setCheckingApp] = useState(false);

  useEffect(() => {
    const unsubscribe = useIPC("hightex").hightex.onCategoryPackageProgress?.(
      setCategoryProgress,
    );
    return () => unsubscribe?.();
  }, []);

  const updates = categoryUpdates.filter((item) => item.update);
  const applicableUpdates = updates.filter(
    ({ update }) =>
      !update?.minDesktopVersion ||
      CategoryDesktopVersion.supports(update.minDesktopVersion),
  );
  const blockedUpdates = updates.filter(
    ({ update }) =>
      update?.minDesktopVersion &&
      !CategoryDesktopVersion.supports(update.minDesktopVersion),
  );
  const appUpdatePending = ["available", "downloading", "downloaded"].includes(
    appStatus.status,
  );
  const updatesRemaining = appUpdatePending || updates.length > 0;
  const applyCategories = async () => {
    if (categoryBusy || !applicableUpdates.length) return;
    setCategoryBusy(true);
    setCategoryError("");
    const installed: number[] = [];
    const failed: string[] = [];
    try {
      for (const item of applicableUpdates) {
        if (!item.update) continue;
        setCategoryProgress(undefined);
        try {
          await useIPC("hightex").hightex.updateCategoryFormat(
            item.category.id,
            item.update.digest,
          );
          installed.push(item.category.id);
        } catch {
          failed.push(item.category.name);
        }
      }
      setCategoryUpdates((current) =>
        current.filter(({ category }) => !installed.includes(category.id)),
      );
      if (failed.length) {
        setCategoryError(
          t("startup_available_updates.category_failed", {
            categories: failed.join(", "),
          }),
        );
      }
    } finally {
      setCategoryProgress(undefined);
      setCategoryBusy(false);
    }
  };

  const checkApp = async () => {
    setCheckingApp(true);
    setAppError("");
    try {
      await updater.check(false);
    } catch {
      setAppError(t("startup_available_updates.app_check_failed"));
    } finally {
      setCheckingApp(false);
    }
  };

  const downloadApp = async () => {
    setAppError("");
    try {
      await updater.download();
    } catch {
      setAppError(t("settings.updater.download_failed"));
    }
  };

  const installApp = async () => {
    setAppError("");
    try {
      const result = await useIPC("updater").updater?.install();
      if (result && !result.ok && !result.cancelled)
        setAppError(result.message || t("settings.updater.install_failed"));
    } catch {
      setAppError(t("settings.updater.install_failed"));
    }
  };

  return (
    <SplashViewport>
      <div
        className="flex flex-1 flex-col items-center justify-center py-8"
        data-startup-update-gate
      >
        <header className="mb-9 flex items-center gap-2 text-xl font-bold tracking-tight">
          <HighTexLogo size={40} replayOnClick={false} />
          <span>HighTex</span>
        </header>
        <main className="w-full">
          <section className="mx-auto w-full max-w-2xl">
            <h1 className="splash-headline text-center">
              {t(updatesRemaining
                ? "startup_available_updates.title"
                : "startup_available_updates.complete")}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-center text-[15px] leading-relaxed text-muted-foreground">
              {t("startup_available_updates.description")}
            </p>

            <div className="mt-9 grid gap-4">
              {appStatus.status === "checking" && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <Loader2 className="size-4 animate-spin" />
                  {t("settings.updater.checking")}
                </p>
              )}

              {appStatus.status === "available" && (
                <section className="rounded-xl border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-semibold">
                        {t("startup_available_updates.app_title")}
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t("startup_available_updates.app_version", {
                          current: appVersion,
                          available: appStatus.info.version,
                        })}
                      </p>
                    </div>
                    <Button
                      className="workspace-primary shrink-0 gap-2"
                      onClick={() => void downloadApp()}
                    >
                      <Download className="size-4" />
                      {t("settings.updater.download")}
                    </Button>
                  </div>
                </section>
              )}

              {appStatus.status === "downloading" && (
                <section className="rounded-xl border bg-card p-5" role="status">
                  <div className="flex items-center justify-between gap-4 font-semibold">
                    <span className="flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin" />
                      {t("settings.updater.downloading", {
                        percent: Math.round(appStatus.progress.percent),
                      })}
                    </span>
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {t("startup_available_updates.download_progress_size", {
                        transferred: megabytes(appStatus.progress.transferred),
                        total: megabytes(appStatus.progress.total),
                      })}
                    </span>
                  </div>
                  <progress
                    className="splash-progress mt-4 !w-full"
                    max={100}
                    value={Math.max(0, Math.min(100, appStatus.progress.percent))}
                    aria-label={t("settings.updater.downloading", {
                      percent: Math.round(appStatus.progress.percent),
                    })}
                  />
                </section>
              )}

              {appStatus.status === "downloaded" && (
                <section className="rounded-xl border bg-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-semibold">
                        {t("settings.updater.ready", {
                          version: appStatus.info.version,
                        })}
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t(isMac
                          ? "settings.updater.mac_install_hint"
                          : "settings.updater.install_hint")}
                      </p>
                    </div>
                    <Button
                      className="workspace-primary shrink-0 gap-2"
                      onClick={() => void installApp()}
                    >
                      <RotateCw className="size-4" />
                      {t("settings.updater.restart_install")}
                    </Button>
                  </div>
                </section>
              )}

              {appStatus.status === "installing" && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <Loader2 className="size-4 animate-spin" />
                  {t("settings.updater.installing")}
                </p>
              )}

              {appStatus.status === "error" && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {t("startup_available_updates.app_check_failed")}
                  </AlertDescription>
                </Alert>
              )}

              {categoryCheckFailed && (
                <Alert variant="warning">
                  <AlertDescription>
                    {t("startup_available_updates.category_check_failed")}
                  </AlertDescription>
                </Alert>
              )}

              {updates.length > 0 && (
                <section className="rounded-xl border bg-card p-5">
                  <div className="flex flex-col gap-5">
                    <div className="min-w-0">
                      <h2 className="font-semibold">
                        {t("startup_available_updates.categories_title", {
                          count: updates.length,
                        })}
                      </h2>
                      <ul className="mt-4 space-y-4">
                        {updates.map(({ category, current, update }) => {
                          const requiresApp = Boolean(
                            update?.minDesktopVersion &&
                              !CategoryDesktopVersion.supports(update.minDesktopVersion),
                          );
                          return (
                            <li
                              key={category.id}
                              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm"
                            >
                              <span className="font-medium">{category.name}</span>
                              <span className="text-muted-foreground">
                                {t("startup_available_updates.category_version", {
                                  current: current?.identity.resourceVersion ?? "—",
                                  available: update?.resourceVersion ?? "",
                                })}
                                {requiresApp && update?.minDesktopVersion && (
                                  <span className="ml-2">
                                    {t("category_page.desktop_update_required", {
                                      version: update.minDesktopVersion,
                                    })}
                                  </span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {categoryProgress && (
                        <div className="mt-5 border-t pt-4">
                          <p className="mb-3 text-sm font-semibold" role="status">
                            {categoryUpdates.find(
                              ({ category }) =>
                                category.id === categoryProgress.identity.categoryId,
                            )?.category.name ?? t("settings.categories.installing")}
                          </p>
                          <CategoryPackageTransfer progress={categoryProgress} />
                        </div>
                      )}
                    </div>
                    {applicableUpdates.length > 0 && (
                      <Button
                        className="workspace-primary w-full gap-2"
                        disabled={categoryBusy}
                        onClick={() => void applyCategories()}
                      >
                        {categoryBusy ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <FolderSync className="size-4" />
                        )}
                        {t(categoryBusy
                          ? "settings.categories.installing"
                          : "startup_available_updates.update_categories")}
                      </Button>
                    )}
                  </div>
                  {categoryError && (
                    <Alert className="mt-3" variant="destructive">
                      <AlertDescription>{categoryError}</AlertDescription>
                    </Alert>
                  )}
                  {updates.length > 0 && applicableUpdates.length === 0 &&
                    blockedUpdates.length === updates.length && (
                      <p className="mt-3 text-sm text-muted-foreground">
                        {t("startup_available_updates.update_app_first")}
                      </p>
                    )}
                </section>
              )}
            </div>

            {appError && (
              <Alert className="mt-4" variant="destructive">
                <AlertDescription>{appError}</AlertDescription>
              </Alert>
            )}

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="ghost"
                className="h-11 gap-2 text-muted-foreground"
                disabled={categoryBusy || appStatus.status === "installing"}
                onClick={onContinue}
              >
                {t(updatesRemaining
                  ? "startup_available_updates.later"
                  : "startup_available_updates.continue")}
                <ArrowRight className="size-4" />
              </Button>
              {appStatus.status === "error" && (
                <Button
                  variant="outline"
                  className="h-11 gap-2"
                  disabled={checkingApp}
                  onClick={() => void checkApp()}
                >
                  <RefreshCcw className={checkingApp ? "size-4 animate-spin" : "size-4"} />
                  {t("settings.updater.check")}
                </Button>
              )}
            </div>
          </section>
        </main>
      </div>
    </SplashViewport>
  );
}
