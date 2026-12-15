import { ArrowRight, FolderSync, RefreshCcw } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { useIPC } from "@/hooks/use-ipc";
import { SplashViewport } from "@/components/splash/viewport";
import { Button } from "@/components/ui/button";
import HighTexLogo from "@/assets/icons/hightex";
import { t } from "@/utils/lang";

export function StartupUpdates({ status }: { status: StartupUpdatesStatus }) {
  const navigate = useNavigate();
  const [acknowledging, setAcknowledging] = useState(false);
  const [error, setError] = useState("");

  const continueAfterAck = async (destination?: string) => {
    if (acknowledging) return;
    setAcknowledging(true);
    setError("");
    try {
      await useIPC("hightex").hightex.startupUpdates.acknowledge();
      navigate(destination ?? "/dashboard", { replace: true });
    } catch (cause) {
      const message = t("startup_updates.acknowledge_error");
      setError(message);
      toast.error(message);
      console.error("Unable to acknowledge startup updates", cause);
    } finally {
      setAcknowledging(false);
    }
  };

  return (
    <SplashViewport>
      <header className="flex items-center gap-2 text-xl font-bold tracking-tight">
        <HighTexLogo size={40} replayOnClick={false} />
        <span>HighTex</span>
      </header>
      <main className="flex min-h-[430px] items-center">
        <section className="max-w-xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {t("startup_updates.eyebrow")}
          </p>
          <h1 className="splash-headline">
            {t("startup_updates.title")}
          </h1>
          {status.app && (
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
              {t("startup_updates.app_updated", {
                version: status.app.to,
              })}
            </p>
          )}
          {status.categories && (
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
              {t("startup_updates.categories_updated")}
            </p>
          )}
          {error && (
            <p className="mt-4 text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="mt-8 flex flex-wrap gap-2">
            {status.categories && (
              <Button
                className="workspace-primary h-11 gap-3 rounded-lg px-5"
                disabled={acknowledging}
                onClick={() => void continueAfterAck("/dashboard/categories")}
              >
                <FolderSync className="size-4" />
                {t("startup_updates.update_categories")}
              </Button>
            )}
            {status.app && (
              <Button
                variant="outline"
                className="h-11 gap-3 rounded-lg px-5"
                disabled={acknowledging}
                onClick={() => void continueAfterAck("/settings")}
              >
                <RefreshCcw className="size-4" />
                {t("startup_updates.update_app")}
              </Button>
            )}
            <Button
              variant="ghost"
              className="h-11 gap-3 text-muted-foreground"
              disabled={acknowledging}
              onClick={() => void continueAfterAck()}
            >
              {acknowledging
                ? t("startup_updates.continuing")
                : t("startup_updates.continue")}
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      </main>
    </SplashViewport>
  );
}
