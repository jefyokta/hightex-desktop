import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  X,
  History,
  LoaderCircle,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { CloudCommit } from "@/cloud/documents";
import { t } from "@/utils/lang";
import { formatDate } from "./version-time";

interface Props {
  archives: CloudCommit[];
  online: boolean;
  busy: boolean;
  pullingSha: string | null;
  loaded: boolean;
  restoreTarget?: HighTexDocument;
  trigger: React.RefObject<HTMLButtonElement | null>;
  wide: boolean;
  open: boolean;
  onOpenChange(open: boolean): void;
  onDownload(sha: string): void;
  onRestore(sha: string): void;
}

export function useCloudHistoryPanel() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [media] = useState(() => window.matchMedia("(min-width: 1100px)"));
  const [wide, setWide] = useState(media.matches);
  const [open, setOpen] = useState(media.matches);
  useEffect(() => {
    const resize = () => {
      setWide(media.matches);
      if (!media.matches) setOpen(false);
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, [media]);

  return { open, setOpen, wide, trigger };
}

export function CloudVersionHistory({
  archives,
  online,
  busy,
  pullingSha,
  loaded,
  restoreTarget,
  wide,
  trigger,
  open: historyOpen,
  onOpenChange: setHistoryOpen,
  onDownload,
  onRestore,
}: Props) {
  const historyList = !loaded ? (
    <p role="status" className="p-2 text-sm text-muted-foreground">
      {t(online && busy ? "common.loading" : "remote.history_unavailable")}
    </p>
  ) : (
    <HistoryList
      archives={archives}
      online={online}
      busy={busy}
      pullingSha={pullingSha}
      onPull={onDownload}
      onRestore={onRestore}
      restoreTarget={restoreTarget}
    />
  );

  if (!wide) {
    return (
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent
          className="max-h-[85vh] grid-rows-[auto_minmax(0,1fr)] sm:max-w-lg"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader className="pr-8">
            <DialogTitle>{t("remote.version_history")}</DialogTitle>
            <DialogDescription>{t("remote.download_old_version")}</DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto overscroll-contain px-1">{historyList}</div>
        </DialogContent>
      </Dialog>
    );
  }
  if (!historyOpen) return null;
  return (
    <aside aria-label={t("remote.version_history")} className="workspace-list-box motion-safe:animate-in motion-safe:fade-in">
      <div className="flex items-center justify-between gap-2 px-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <History className="size-4" />
          {t("remote.version_history")}
        </h2>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => {
            setHistoryOpen(false);
            trigger.current?.focus();
          }}
          aria-label={t("remote.close_history")}
        >
          <X />
        </Button>
      </div>
      <p className="px-2 text-xs text-muted-foreground">{t("remote.download_old_version")}</p>
      {historyList}
    </aside>
  );
}

function HistoryList({
  archives,
  online,
  busy,
  pullingSha,
  onPull,
  onRestore,
  restoreTarget,
}: {
  archives: CloudCommit[];
  online: boolean;
  busy: boolean;
  pullingSha: string | null;
  onPull: (sha: string) => void;
  onRestore: (sha: string) => void;
  restoreTarget?: HighTexDocument;
}) {
  if (!archives.length) {
    return (
      <div className="px-2 py-5 text-center">
        <p className="text-sm font-medium">
          {t("remote.no_previous_versions")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("remote.previous_versions_hint")}
        </p>
      </div>
    );
  }

  return (
    <ol className="mt-2 space-y-2">
      {archives.map((commit) => (
        <li key={commit.sha256} className="space-y-2 px-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="wrap-break-word text-sm font-medium">
              {commit.message || (
                <span className="font-normal text-muted-foreground">
                  {t("remote.no_note")}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDate(commit.created_at)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-auto max-w-full py-1 whitespace-normal"
              onClick={() => commit.sha256 && onPull(commit.sha256)}
              disabled={!online || busy || !commit.sha256}
              aria-label={t("remote.download_version", {
                date: formatDate(commit.created_at),
              })}
            >
              {pullingSha === commit.sha256 ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <ArrowDownToLine className="size-4" />
              )}
              {t("remote.copy")}
            </Button>
            {restoreTarget && (
              <p className="text-xs text-muted-foreground wrap-anywhere">
                {t("remote.restore_target", { title: restoreTarget.title || t("remote.untitled") })}
              </p>
            )}
            <Button
              variant="destructive"
              size="sm"
              className="h-auto max-w-full py-1 whitespace-normal"
              disabled={!online || busy || !restoreTarget || !commit.sha256}
              onClick={() => commit.sha256 && onRestore(commit.sha256)}
            >
              {t("remote.restore")}
            </Button>
          </div>
        </li>
      ))}
    </ol>
  );
}
