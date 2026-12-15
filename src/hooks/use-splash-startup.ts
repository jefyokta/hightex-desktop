import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useRef, useState } from "react";
import { CategoryEmpty } from "@/exception/categories-empty";
import { ShouldReport } from "@/exception/should-report";

type StartupPhase = "preparing" | "ready" | "local";
export interface StartupUpdateAvailability {
  app: UpdaterStatus;
  categories: CategoryFormatListItem[] | null;
}

interface StartupCheckResult {
  app: UpdaterStatus;
  prefetch: StartupPrefetchResult;
}

export function useSplashStartup(online: boolean) {
  const [phase, setPhase] = useState<StartupPhase>(() =>
    online && navigator.onLine ? "preparing" : "local",
  );
  const [progress, setProgress] = useState(0);
  const [version, setVersion] = useState("");
  const [startupUpdates, setStartupUpdates] = useState<StartupUpdatesStatus>({
    pending: false,
  });
  const [availableUpdates, setAvailableUpdates] =
    useState<StartupUpdateAvailability | null>(null);
  const preparation = useRef<Promise<StartupCheckResult> | null>(null);
  const metadata = useRef<Promise<[string, Category[]]> | null>(null);

  useEffect(() => {
    let active = true;
    metadata.current ??= Promise.all([
      useIPC("hightex").hightex.version(),
      useIPC("hightex").hightex.categories(),
    ]);
    void metadata.current
      .then(([value, categories]) => {
        if (!active) return;
        setVersion(value);
        if (!categories?.length) throw new CategoryEmpty();
      })
      .catch((error: unknown) => {
        if (active) window.dispatchEvent(new ErrorEvent("error", { error }));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!online || !navigator.onLine) {
      preparation.current = null;
      setAvailableUpdates(null);
      setPhase("local");
      return;
    }
    setPhase("preparing");
    setProgress(0);
    const unsubscribe = useIPC("hightex").hightex.onPrefetchProgress((data) => {
      if (!active || !Number.isFinite(data.progress)) return;
      setProgress(Math.max(0, Math.min(100, data.progress ?? 0)));
    });
    // Reuse the same request when StrictMode replays the mount effect.
    if (!preparation.current) {
      const appCheck = useIPC("updater").updater?.check(false).catch((error) => ({
        status: "error",
        message: error instanceof Error ? error.message : "App update check failed.",
        manual: false,
      } satisfies UpdaterStatus)) ??
        Promise.resolve({
          status: "disabled",
          reason: "Auto updater is unavailable.",
          manual: false,
        } satisfies UpdaterStatus);
      const prefetch = useIPC("hightex").hightex.prefetch().catch(() => ({
        ready: false,
      } satisfies StartupPrefetchResult));
      preparation.current = Promise.all([prefetch, appCheck]).then(
        ([prefetchResult, app]) => ({ prefetch: prefetchResult, app }),
      );
    }
    void preparation.current
      .then(async ({ prefetch, app }) => {
        if (!active) return;
        if (prefetch.ready) setProgress(100);
        setAvailableUpdates({ app, categories: prefetch.categoryUpdates ?? null });
        try {
          setStartupUpdates(
            await useIPC("hightex").hightex.startupUpdates.status(),
          );
        } catch (error) {
          window.dispatchEvent(
            new ErrorEvent("error", {
              error: new ShouldReport(
                "Unable to load startup update status.",
                error,
              ),
            }),
          );
        }
        setPhase(prefetch.ready ? "ready" : "local");
      })
      .catch((error: unknown) => {
        if (!active) return;
        window.dispatchEvent(new ErrorEvent("error", { error }));
        setPhase("local");
      });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [online]);

  return { phase, progress, version, startupUpdates, availableUpdates };
}
