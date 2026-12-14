import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { Page, PageNotice } from "@/components/dashboard/page";
import { EmptyState } from "@/components/dashboard/empty-state";
import { enUS, id as indonesian } from "date-fns/locale";
import { formatDistanceToNow } from "date-fns";
import { CalendarClock, FileArchive, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { confirm } from "@/utils/confirm";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t, getCurrentLanguage } from "@/utils/lang";

const loadSnapshots = async () => {
  return (await useIPC("ipcRenderer").ipcRenderer.invoke(
    "snapshots",
  )) as SnapshotEntity[];
};

const formatRelativeDate = (value: Date | string | null | undefined) => {
  if (!value) return t("snapshots.unknown_time");

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t("snapshots.unknown_time");

  return formatDistanceToNow(date, {
    addSuffix: true,
    locale: getCurrentLanguage() === "id" ? indonesian : enUS,
  });
};

const formatSnapshotType = (type: string) => {
  return type
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

// duplicate should use @/src/utils/snapshot.ts
const getSnapshotTitle = (snapshot: SnapshotEntity) => {
  if (snapshot.type === "advising") {
    return `${t("snapshots.advising")} ${new Date(snapshot.createdAt).toLocaleString()}`;
  }

  return formatSnapshotType(snapshot.type);
};

export const Snapshot = () => {
  useAppLanguage();
  const navigate = useNavigate();
  const [snapshots, setSnapshots] = useState<SnapshotEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const items = await loadSnapshots();
      setSnapshots(items);
    } catch (err) {
      console.error(err);
      setError(t("snapshots.load_error"));
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteSnapshot = async (snapshot: SnapshotEntity) => {
    const label = getSnapshotTitle(snapshot);
    const confirmed = await confirm({
      title: t("snapshots.delete_title", { label }),
      desc: t("snapshots.delete_description"),
      destructive: true,
      confirmText: t("snapshots.delete"),
    });

    if (!confirmed) {
      return;
    }

    const toastId = toast.loading(t("snapshots.deleting"));
    setDeletingId(snapshot.id);

    try {
      const deleted = await useIPC("ipcRenderer").ipcRenderer.invoke(
        "snapshot:delete",
        snapshot.id,
      );

      if (!deleted) {
        throw new Error(t("snapshots.not_found"));
      }

      setSnapshots((items) => items.filter((item) => item.id !== snapshot.id));
      toast.success(t("snapshots.deleted"), { id: toastId });
    } catch (err) {
      console.error(err);
      toast.dismiss(toastId);
      throw new ShouldNotified({
        message: t("snapshots.delete_error"),
        description:
          err instanceof Error ? err.message : t("snapshots.delete_failed"),
      });
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    refresh();
  }, [refresh]);

  const latest = snapshots.reduce((acc, snapshot) => {
    const time = new Date(snapshot.updatedAt ?? snapshot.createdAt).getTime();
    return Number.isFinite(time) && time > acc ? time : acc;
  }, 0);

  return (
    <Page
      tone="ink"
      title={t("snapshots.title")}
      description={t("snapshots.description")}
      actions={
        <Button
          data-tour="snapshot-refresh"
          variant="secondary"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw className={loading ? "animate-spin" : ""} />
          {t("snapshots.refresh")}
        </Button>
      }
    >
      <section className="min-w-0">
        {!loading && snapshots.length > 0 && (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {t("snapshots.count", { count: snapshots.length })}
            </h2>
            {latest > 0 && (
              <p className="text-xs text-muted-foreground">
                {t("snapshots.latest")}: {formatRelativeDate(new Date(latest))}
              </p>
            )}
          </div>
        )}
        {error && (
          <PageNotice tone="destructive" className="mt-4">
            {error}
          </PageNotice>
        )}

        <div className="mt-5">
          {loading ? (
            <EmptyState compact title={t("snapshots.loading")} />
          ) : error && !snapshots.length ? null : snapshots.length === 0 ? (
            <EmptyState
              compact
              icon={<FileArchive className="size-5" />}
              title={t("snapshots.empty")}
            />
          ) : (
            <ol className="workspace-list-box space-y-1">
              {snapshots.map((snapshot) => {
                const title = getSnapshotTitle(snapshot);

                return (
                  <li key={snapshot.id}>
                    <div className="workspace-list-row flex items-center gap-3 rounded-lg p-3">
                      <button
                        data-tour="snapshot-open"
                        onClick={() =>
                          navigate(`/dashboard/snapshots/${snapshot.id}`)
                        }
                        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <span
                          className="workspace-tile grid size-9 shrink-0 place-items-center"
                          aria-hidden="true"
                        >
                          <FileArchive className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 text-sm font-semibold">
                            {title}
                          </span>
                          <span className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                            {snapshot.filePath}
                          </span>
                        </span>
                      </button>
                      <span className="hidden shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
                        <CalendarClock size={13} />
                        {formatRelativeDate(
                          snapshot.updatedAt ?? snapshot.createdAt,
                        )}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={deletingId === snapshot.id}
                        onClick={() => deleteSnapshot(snapshot)}
                        className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title={t("snapshots.delete_snapshot")}
                      >
                        {deletingId === snapshot.id ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <Trash2 />
                        )}
                        <span className="sr-only">
                          {t("snapshots.delete_snapshot")}
                        </span>
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        {snapshots.length > 0 && (
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            {t("snapshots.archive_hint")}
          </p>
        )}
      </section>
    </Page>
  );
};
