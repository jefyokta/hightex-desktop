import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { academicProgress } from "@/cloud/academic-progress";
import { Button } from "@/components/ui/button";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useOnline } from "@/hooks/use-online";
import { useUser } from "@/hooks/use-user";
import { t } from "@/utils/lang";

export function AcademicProgressNotice() {
  const { user, refresh } = useUser();
  const online = useOnline();
  const language = useAppLanguage();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const progress = user && academicProgress(user.academic_progress, language);
  if (!user || !progress) return null;
  const stale = failed || user.academicProgressStale;
  return (
    <section aria-label={t("cloud_academic.progressTitle")} className="mb-5 border-b pb-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium text-muted-foreground">{t("cloud_academic.progressTitle")}</h2>
        <Button size="icon-sm" variant="ghost" disabled={pending || !online}
          title={t("cloud_academic.progressRefresh")} aria-label={t("cloud_academic.progressRefresh")}
          onClick={async () => {
            setPending(true);
            try { await refresh(); setFailed(false); }
            catch { setFailed(true); }
            finally { setPending(false); }
          }}>
          <RefreshCw className={pending ? "motion-safe:animate-spin" : ""} />
        </Button>
      </div>
      {progress.completed && <p>{t("cloud_academic.progressCompleted")}</p>}
      <div className="divide-y">
        {progress.phases.map((phase, index) => (
          <div key={index} className="grid gap-1 py-1.5 sm:grid-cols-[1fr_auto] sm:gap-x-4">
            <h3 className="font-semibold break-words">
              {phase.name}
              {phase.attempt && <span className="font-normal text-muted-foreground"> · {t("cloud_academic.progressAttempt", { number: phase.attempt })}</span>}
            </h3>
            {phase.appointment && <p className="tabular-nums">{phase.appointment}</p>}
            <p className="text-muted-foreground sm:col-span-2">{t(phase.next)}</p>
          </div>
        ))}
      </div>
      {(!online || stale) && <p role="status" className="mt-1 text-xs text-muted-foreground">
        {t(!online ? "cloud_academic.progressOffline" : "cloud_academic.progressError")}
      </p>}
    </section>
  );
}
