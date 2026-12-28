import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  loadLecturerDirectory,
  removeLecturer,
  useLecturerDirectory,
} from "@/hooks/use-lecturer-directory";
import { t } from "@/utils/lang";
import { name } from "@/utils/name";
import { Page, PageNotice } from "./dashboard/page";
import { EmptyState } from "./dashboard/empty-state";
import { LecturerEditor } from "./lecturer-editor";
import { LecturerImportButton } from "./lecturer-import";
import { LecturerCloudButton } from "./lecturer-cloud";
import { LecturerSourceLabel } from "./lecturer-source";
import { Button } from "./ui/button";
import { ListSearch } from "@/components/dashboard/list-search";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

const initials = (value: string) =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

export function LecturerDirectoryManager() {
  const directory = useLecturerDirectory();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [editing, setEditing] = useState<LecturerDirectoryEntry | "new" | null>(
    null,
  );
  const [deleting, setDeleting] = useState<LecturerDirectoryEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const search = query.trim().toLocaleLowerCase();
  const sources = directory.data.reduce<Record<string, number>>(
    (counts, row) => {
      counts[row.source.type] = (counts[row.source.type] ?? 0) + 1;
      return counts;
    },
    {},
  );
  const matches = directory.data.filter(
    (row) =>
      (source === "all" || row.source.type === source) &&
      `${row.name} ${row.nip}`.toLocaleLowerCase().includes(search),
  );
  const pageSize = 100;
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(matches.length / pageSize) - 1),
  );
  const start = currentPage * pageSize;
  return (
    <Page
      tone="ink"
      data-lecturer-directory-manager
      title={t("lecturers.title")}
      description={t("lecturers.page_description")}
      actions={
        <>
          <LecturerImportButton disabled={directory.loading || !!directory.error} />
          <Button
            type="button"
            className="workspace-primary"
            disabled={directory.loading || !!directory.error}
            data-tour="lecturer-add"
            onClick={() => setEditing("new")}
          >
            <Plus />
            {t("lecturers.add")}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-background pb-1 sm:sticky sm:top-0 sm:z-20">
            <div className="min-w-0 flex-auto basis-60">
              <ListSearch value={query} change={text => { setQuery(text); setPage(0); }} label={t("lecturers.search")} />
            </div>
            <div role="group" aria-label={t("lecturers.source_label")} className="workspace-segments">
              {(["all", "manual", "file", "cloud", "unknown"] as const).map(key => {
                const count = key === "all" ? directory.data.length : sources[key] ?? 0;
                if (key === "unknown" && !count && source !== key) return null;
                return (
                  <button
                    type="button"
                    key={key}
                    value={key}
                    aria-pressed={source === key}
                    onClick={() => {
                      setSource(key);
                      setPage(0);
                    }}
                  >
                    {key === "all" ? t("lecturers.all_sources") : t(`lecturers.source_${key}`)}
                    <span className="tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <p className="sr-only" role="status">
            {t("lecturers.local_status", { count: directory.data.length })}
          </p>
          <LecturerCloudButton disabled={directory.loading || !!directory.error} />
          {directory.error ? (
            <PageNotice
              tone="destructive"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void loadLecturerDirectory()}
                >
                  {t("lecturers.retry")}
                </Button>
              }
            >
              {t("lecturers.storage_error")}
            </PageNotice>
          ) : directory.loading ? (
            <EmptyState
              compact
              role="status"
              title={t("lecturers.loading")}
            />
          ) : !matches.length ? (
            <EmptyState
              compact
              role="status"
              title={t(
                directory.data.length ? "lecturers.none" : "lecturers.empty_hint",
              )}
              action={(search || source !== "all") && (
                <Button variant="secondary" onClick={() => {
                  setQuery("");
                  setSource("all");
                  setPage(0);
                }}>
                  {t("dashboard.clear_filters")}
                </Button>
              )}
            />
          ) : (
            <ul
              className="workspace-list-box space-y-1"
              aria-label={t("lecturers.title")}
            >
              {matches.slice(start, start + pageSize).map((row) => (
                <li
                  key={row.id}
                  data-lecturer-row
                  className="group flex items-center gap-3 rounded-md px-3 py-3 transition-colors hover:bg-foreground/5 sm:gap-4 sm:px-4"
                >
                  <span
                    className="workspace-tile grid size-10 shrink-0 place-items-center text-xs font-semibold"
                    aria-hidden="true"
                  >
                    {initials(row.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="wrap-break-word text-sm font-semibold leading-relaxed">
                      {name(row.name)}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="break-all text-xs tabular-nums text-muted-foreground">
                        {row.nip || t("lecturers.nip_missing")}
                      </p>
                      <span className="sm:hidden">
                        <LecturerSourceLabel source={row.source} />
                      </span>
                    </div>
                  </div>
                  <div className="hidden min-w-0 sm:block">
                    <LecturerSourceLabel source={row.source} />
                  </div>
                  <div className="flex gap-1 text-muted-foreground">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      title={t("lecturers.edit_person", { name: row.name })}
                      aria-label={t("lecturers.edit_person", { name: row.name })}
                      onClick={() => setEditing(row)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      title={t("lecturers.delete_person", { name: row.name })}
                      aria-label={t("lecturers.delete_person", {
                        name: row.name,
                      })}
                      onClick={() => setDeleting(row)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!directory.error && matches.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {t("lecturers.page_status", {
                  from: start + 1,
                  to: Math.min(start + pageSize, matches.length),
                  total: matches.length,
                })}
              </span>
              {matches.length > pageSize && (
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    {t("lecturers.previous_page")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={start + pageSize >= matches.length}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    {t("lecturers.next_page")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>
        <p className="text-xs leading-relaxed text-muted-foreground">{t("lecturers.local_hint")}</p>
      </div>
      {editing && (
        <LecturerEditor
          entry={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      <Dialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
      >
        <DialogContent showCloseButton={!busy}>
          <DialogHeader>
            <DialogTitle>
              {t("lecturers.delete_person", { name: deleting?.name })}
            </DialogTitle>
            <DialogDescription>{t("lecturers.delete_hint")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (!deleting || busy) return;
                setBusy(true);
                try {
                  await removeLecturer(deleting.id);
                  setDeleting(null);
                } catch {
                  toast.error(t("lecturers.delete_error"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("lecturers.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  );
}
