import { useSyncExternalStore } from "react";
import { Check, HardDrive, LoaderCircle, RefreshCw } from "lucide-react";
import type { Chapter } from "@/editor/chapter";
import { localAutosave } from "@/editor/event/local-autosave";
import { t } from "@/utils/lang";
import { ToolbarButton } from "./toolbar-button";

export function LocalSaveStatus({ chapter }: { chapter: Chapter }) {
  const autosave = localAutosave(chapter.document);
  const status = useSyncExternalStore(autosave.subscribe, autosave.read);
  const label = t(`editor.autosave.${status}`);
  const Icon = status === "saving" ? LoaderCircle : status === "saved" ? Check : HardDrive;
  return (
    <div data-local-save={status}>
      {status === "failed" ? (
        <ToolbarButton icon={RefreshCw} title={label} onClick={() => void autosave.retry()}>
          <span role="alert">{t("editor.autosave.retry")}</span>
        </ToolbarButton>
      ) : (
        <div title={label} role="status" aria-label={label} aria-busy={status !== "saved"}>
          <Icon aria-hidden className={status === "saving" ? "motion-safe:animate-spin" : ""} />
          <span>{label}</span>
        </div>
      )}
    </div>
  );
}
