import { useState } from "react";
import { Link } from "react-router-dom";
import { Compass, House, LoaderCircle, RotateCcw, Waypoints } from "lucide-react";
import { Button } from "@/components/ui/button";
import HighTexLogo from "@/assets/icons/hightex";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useAppTheme } from "@/hooks/use-app-theme";
import { useIPC } from "@/hooks/use-ipc";
import { t } from "@/utils/lang";

export function RouteErrorPage() {
  useAppLanguage();
  useAppTheme();
  const [restarting, setRestarting] = useState(false);
  const [restartFailed, setRestartFailed] = useState(false);

  const restart = async () => {
    setRestarting(true);
    setRestartFailed(false);
    try {
      await useIPC("application").application.restart();
      setRestarting(false);
    } catch {
      setRestarting(false);
      setRestartFailed(true);
    }
  };

  return (
    <main className="relative isolate min-h-dvh overflow-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-80 left-[58%] size-[54rem] -translate-x-1/2 rounded-full bg-card/70 blur-3xl" />
        <div className="absolute -bottom-80 -right-72 size-[42rem] rounded-full bg-muted/80 blur-3xl" />
      </div>
      <div className="mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-6 py-7 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <HighTexLogo size={36} replayOnClick={false} />
            <span className="text-sm font-semibold tracking-tight">HighTex</span>
          </div>
          <span className="hidden items-center gap-2 text-[10px] font-medium tracking-[0.2em] text-muted-foreground sm:flex">
            <span className="size-1.5 rounded-full bg-foreground/60" />
            {t("route_error.eyebrow")}
          </span>
        </header>

        <div className="grid flex-1 items-center gap-4 pb-5 pt-12 md:grid-cols-[1.05fr_0.95fr] md:gap-8 md:pt-0">
          <section className="relative z-10 flex flex-col items-start py-5 md:py-12">
            <div className="mb-7 inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.2em] text-muted-foreground">
              <Waypoints className="size-3.5" />
              {t("route_error.status")}
            </div>
            <h1 className="max-w-[12ch] text-[clamp(2.7rem,5vw,4.75rem)] leading-[0.98] font-semibold tracking-[-0.065em] text-balance">
              {t("route_error.title")}
            </h1>
            <p className="mt-5 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
              {t("route_error.description")}
            </p>

            <nav
              aria-label={t("route_error.actions")}
              className="mt-9 flex flex-wrap items-center gap-3"
            >
              <Button
                asChild
                className="h-11 gap-2 rounded-xl px-5 shadow-sm"
              >
                <Link to="/">
                  <House className="size-4" />
                  {t("route_error.home")}
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={restarting}
                className="h-11 gap-2 rounded-xl px-5"
                onClick={() => void restart()}
              >
                {restarting ? (
                  <LoaderCircle className="size-4 motion-safe:animate-spin" />
                ) : (
                  <RotateCcw className="size-4" />
                )}
                {t(restarting ? "route_error.restarting" : "route_error.restart")}
              </Button>
            </nav>
            {restartFailed && (
              <p role="alert" className="mt-4 max-w-md text-sm text-destructive">
                {t("route_error.restart_failed")}
              </p>
            )}

            <div className="mt-12 flex items-center gap-3 text-[10px] font-medium tracking-[0.16em] text-muted-foreground/80">
              <span className="h-px w-9 bg-muted-foreground/50" />
              <span>{t("route_error.footer")}</span>
            </div>
          </section>
          <RouteArtwork />
        </div>
      </div>
    </main>
  );
}

function RouteArtwork() {
  return (
    <aside
      aria-hidden="true"
      className="relative min-h-[300px] overflow-hidden md:min-h-[560px]"
    >
      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:34px_34px] opacity-30 [mask-image:radial-gradient(ellipse_at_center,black_8%,transparent_72%)]" />
      <div className="absolute inset-[8%] rounded-full border border-border/45" />
      <div className="absolute inset-[19%] rounded-full border border-dashed border-border/60" />
      <div className="absolute inset-[31%] rounded-full border border-border/35" />

      <svg
        viewBox="0 0 420 420"
        className="absolute inset-0 size-full text-muted-foreground"
        fill="none"
      >
        <path
          d="M75 328C103 285 112 239 151 229C188 220 205 239 226 198"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M226 198C253 145 277 145 302 133C325 122 329 94 352 72"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="5 8"
          opacity=".55"
        />
        <circle cx="75" cy="328" r="5" fill="currentColor" />
        <circle cx="352" cy="72" r="5" fill="currentColor" />
      </svg>

      <div className="absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-background/70 text-foreground backdrop-blur">
        <Compass className="size-10 stroke-[1.25]" />
        <span className="absolute -bottom-7 whitespace-nowrap text-[9px] font-medium tracking-[0.2em] text-muted-foreground">
          {t("route_error.lost")}
        </span>
      </div>

      <div className="absolute bottom-[13%] left-[12%] flex items-center gap-2 text-[9px] font-semibold tracking-[0.16em] text-muted-foreground">
        <span className="size-2 rounded-full bg-foreground/70" />
        <span>{t("route_error.origin")}</span>
      </div>
      <div className="absolute right-[9%] top-[12%]">
        <span className="block text-[8px] font-medium tracking-[0.17em] text-muted-foreground">
          {t("route_error.destination")}
        </span>
        <span className="mt-1 block font-mono text-2xl font-medium tracking-tight text-foreground/70">
          0x??
        </span>
      </div>
      <div className="absolute bottom-[10%] right-[10%] font-mono text-[9px] tracking-[0.14em] text-muted-foreground/70">
        HTX / NAV-01
      </div>
    </aside>
  );
}
