import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Cloud, LogOut, WifiOff } from "lucide-react";
import { MotionConfig, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import { useSplashStartup } from "@/hooks/use-splash-startup";
import { Button } from "@/components/ui/button";
import { LayoutTextFlip } from "@/components/ui/layout-text-flip";
import { ContributorsDialog } from "@/components/splash/contributors-dialog";
import { SplashDocumentPreview } from "@/components/splash/document-preview";
import { GitHubSupport } from "@/components/splash/github-support";
import { DonateButton } from "@/components/splash/donate-button";
import { SplashViewport } from "@/components/splash/viewport";
import { t } from "@/utils/lang";
import HighTexLogo from "@/assets/icons/hightex";
import { StartupUpdates } from "@/pages/startup-updates";
import { StartupAvailableUpdates } from "@/pages/startup-available-updates";
import "@/css/splash.css";

const thanks = [
  { name: "Tengku Khairil Ahsyar", role: "Lovely Mentor" },
  { name: "Bintang Aditiya", role: "The First User" },
  { name: "Rafiki Syahputra", role: "Testing Partner" },
  { name: "Irvandi Kurniawan", role: "Best of The Best Friend" },
];

export const Splash = () => {
  useAppLanguage();
  const navigate = useNavigate();
  const { user } = useUser();
  const online = useOnline();
  const {
    phase,
    progress,
    version,
    startupUpdates,
    availableUpdates,
  } = useSplashStartup(online);
  const reducedMotion = useReducedMotion();
  const [loggingOut, setLoggingOut] = useState(false);
  const [startupUpdatesDeferred, setStartupUpdatesDeferred] = useState(false);
  const preparing = phase === "preparing";
  const hasAvailableUpdates = Boolean(
    availableUpdates &&
      (availableUpdates.app.status === "available" ||
        (availableUpdates.categories?.length ?? 0) > 0),
  );
  if (hasAvailableUpdates && !startupUpdatesDeferred) {
    return (
      <StartupAvailableUpdates
        availability={availableUpdates!}
        appVersion={version}
        onContinue={() => setStartupUpdatesDeferred(true)}
      />
    );
  }
  if (startupUpdates.pending && !startupUpdatesDeferred) {
    return <StartupUpdates status={startupUpdates} />;
  }
  if (preparing) {
    return (
      <SplashViewport>
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <HighTexLogo size={40} replayOnClick={false} />
            <span>HighTex</span>
          </div>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Cloud className="size-4" />
            {t("splash.online")}
          </span>
        </header>
        <main className="flex min-h-[430px] items-center">
          <div>
            <h1 className="text-3xl font-semibold">
              {t("splash.preparing")}
            </h1>
            <progress
              aria-label={t("splash.getting_ready")}
              className="splash-progress mt-6"
              value={progress}
              max={100}
            />
          </div>
        </main>
      </SplashViewport>
    );
  }

  const logout = async () => {
    setLoggingOut(true);
    try {
      const result = await useIPC("session").session.logout();
      if (!result.revoked) toast.warning(t("desktop_auth.logout_unconfirmed"));
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <SplashViewport>
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <HighTexLogo size={40} replayOnClick={false} />
            <span aria-hidden="true">HighTex</span>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            {version && <span className="tabular-nums">v{version}</span>}
            <span className="flex items-center gap-1.5">
              {online ? <Cloud className="size-4" /> : <WifiOff className="size-4" />}
              {online ? t("splash.online") : t("splash.offline")}
            </span>
          </div>
        </header>

        <main className="splash-spread">
          <div className="min-w-0">
            <h1 className="splash-headline">
              {t("splash.headline")}{" "}
              <em>{t("splash.headline_end")}</em>
            </h1>
            <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-pretty text-muted-foreground">
              {t("splash.description")}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-2">
              <Button
                className="workspace-primary group h-11 gap-5 rounded-lg px-5"
                disabled={preparing}
                aria-busy={preparing}
                onClick={() => navigate("/dashboard")}
              >
                {preparing ? t("splash.preparing") : t("splash.start_writing")}
                {preparing ? (
                  <span className="tabular-nums">{Math.round(progress)}%</span>
                ) : (
                  <ArrowRight className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                )}
              </Button>
              {user && (
                <Button
                  variant="ghost"
                  className="h-11 text-muted-foreground"
                  disabled={preparing || loggingOut}
                  onClick={() => void logout()}
                >
                  <LogOut className="size-4" />
                  {t("common.logout")}
                </Button>
              )}
            </div>
            <div className="mt-3 min-h-6 text-xs text-muted-foreground" role="status">
              {preparing ? (
                <progress
                  aria-label={t("splash.getting_ready")}
                  className="splash-progress"
                  value={progress}
                  max={100}
                />
              ) : (
                <>
                  {phase === "ready" && <span className="sr-only">{t("splash.ready")} </span>}
                  {user
                    ? t("splash.welcome_back", { name: user.name.split(" ")[0] })
                    : t("splash.no_account")}
                  {phase === "local" && <p className="mt-1">{t("splash.local_ready")}</p>}
                </>
              )}
            </div>
          </div>
          <SplashDocumentPreview />
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="min-h-9 min-w-0 flex-1 basis-72 text-xs text-muted-foreground">
            {reducedMotion ? (
              <p className="text-xs text-muted-foreground">
                {t("splash.thanks_to")}{" "}
                {thanks.map((person) => person.name).join(" · ")}
              </p>
            ) : (
              <LayoutTextFlip
                text={t("splash.thanks_to")}
                words={thanks}
                duration={4500}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <GitHubSupport />
            <ContributorsDialog />
            <DonateButton />
          </div>
        </footer>
      </SplashViewport>
    </MotionConfig>
  );
};
