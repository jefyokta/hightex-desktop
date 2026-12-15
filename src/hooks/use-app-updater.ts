import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { t } from "@/utils/lang";

export function useAppUpdater() {
  const [status, setStatus] = useState<UpdaterStatus | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(
    () =>
      useIPC("updater").updater?.onStatus((next) => {
        setStatus(next);
        if (next.status !== "checking" && next.status !== "downloading")
          setChecking(false);
      }),
    [],
  );

  const check = async (manual = true) => {
    setChecking(true);
    try {
      const result = await useIPC("updater").updater?.check(manual);
      if (result) setStatus(result);
    } catch {
      setStatus({ status: "error", manual, message: t("settings.updater.check_failed") });
    } finally {
      setChecking(false);
    }
  };

  const download = async () => {
    await useIPC("updater").updater?.download();
  };

  const install = async () => {
    const result = await useIPC("updater").updater?.install();
    if (result && !result.ok && !result.cancelled) {
      toast.error(result.message || t("settings.updater.install_failed"));
    }
  };

  const canCheck =
    !checking &&
    !["checking", "downloading", "downloaded", "installing"].includes(
      status?.status ?? "",
    );

  return { status, checking, canCheck, check, download, install };
}
