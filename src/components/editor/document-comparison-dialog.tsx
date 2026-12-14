import { Disclosure } from "@/components/ui/disclosure";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, RefreshCw } from "lucide-react";
import { NativeSelect } from "@/components/ui/native-select";
import { ComparisonChapter } from "./comparison-chapter";
import { diffText } from "@/editor/storage/comparison-text";
import { chapterBlockChanges } from "@/editor/storage/comparison-blocks";
import { chapterInlineChanges } from "@/editor/storage/comparison-inline";
import type { DocumentComparison } from "@/editor/storage/document-comparison";
import {
  comparisonEntries,
  type ComparisonViewEntry,
} from "@/editor/storage/comparison-entries";
import { t } from "@/utils/lang";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const statusTone = {
  added: "bg-lime-300/30 text-foreground",
  removed: "bg-foreground text-background",
  modified: "bg-muted text-foreground",
} as const;

function Status({ status }: { status: "added" | "removed" | "modified" }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-1 text-xs ${statusTone[status]}`}
    >
      {t(`editor.branches.compare_status.${status}`)}
    </span>
  );
}

function SummaryStat({
  status,
  value,
}: {
  status: "added" | "removed" | "modified";
  value: number;
}) {
  return (
    <div
      data-comparison-count={status}
      className={`rounded-lg px-2 py-2 text-center ${statusTone[status]}`}
    >
      <p className="text-lg font-semibold leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] leading-tight">
        {t(`editor.branches.compare_status.${status}`)}
      </p>
    </div>
  );
}

const sectionLabel = (key: string) => {
  switch (key) {
    case "document":
      return t("editor.branches.compare_section.document");
    case "config":
      return t("editor.branches.compare_section.config");
    case "profile":
      return t("editor.branches.compare_section.profile");
    case "chapters":
      return t("editor.branches.compare_section.chapters");
    case "images":
      return t("editor.branches.compare_section.images");
    case "profilePicture":
      return t("editor.branches.compare_section.profilePicture");
    case "variables":
      return t("editor.branches.compare_section.variables");
    case "aliases":
      return t("editor.branches.compare_section.aliases");
    case "references":
      return t("editor.branches.compare_section.references");
    default:
      return key;
  }
};

export function DocumentComparisonDialog({
  open,
  onOpenChange,
  comparison,
  loading,
  failed,
  stale = false,
  onRetry,
  title,
  beforeLabel,
  afterLabel,
  error,
  description,
  controls,
  emptyMessage,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  comparison?: DocumentComparison;
  loading: boolean;
  failed: boolean;
  stale?: boolean;
  onRetry(): void;
  title: string;
  beforeLabel: string;
  afterLabel: string;
  error?: string;
  description?: string;
  controls?: ReactNode;
  emptyMessage?: string;
}) {
  useAppLanguage();
  const [location, setLocation] = useState<{ id: string; change: number }>();
  const [details, setDetails] = useState(false);
  const [side, setSide] = useState<"main" | "branch">("branch");
  useEffect(() => {
    if (!open) {
      setLocation(undefined);
      setDetails(false);
      setSide("branch");
    }
  }, [open]);
  const viewport = useDialogViewport();
  const entries = useMemo(
    () => (comparison ? comparisonEntries(comparison, details) : []),
    [comparison, details],
  );
  const navigation = useMemo(() => {
    const changed = entries.filter((item) => item.changed);
    if (details)
      return entries.filter(
        (item) => item.changed || item.section !== "chapters",
      );
    return changed.length ? changed : entries;
  }, [entries, details]);
  const selected =
    navigation.find((item) => item.id === location?.id) ??
    navigation.find((item) => item.changed) ??
    navigation[0];
  const index = selected ? navigation.indexOf(selected) : -1;
  const previous = navigation
    .slice(0, index)
    .reverse()
    .find((item) => item.changed);
  const next = navigation.slice(index + 1).find((item) => item.changed);
  const blocks = useMemo(
    () =>
      selected?.section === "chapters" && selected.changed
        ? chapterBlockChanges(
            JSON.parse(selected.entry.before ?? "[]"),
            JSON.parse(selected.entry.after ?? "[]"),
          )
        : {
            main: selected?.entry.beforeNodes?.map(() => false) ?? [],
            branch: selected?.entry.afterNodes?.map(() => false) ?? [],
            changes: [],
          },
    [selected],
  );
  const inline = useMemo(
    () =>
      chapterInlineChanges(
        selected?.entry.beforeNodes ?? [],
        selected?.entry.afterNodes ?? [],
        blocks.changes,
      ),
    [selected, blocks],
  );
  const lastChange = Math.max(0, blocks.changes.length - 1);
  const change =
    location && location.id === selected?.id
      ? location.change < 0
        ? lastChange
        : Math.min(location.change, lastChange)
      : 0;
  const current = blocks.changes[change];
  const move = (direction: -1 | 1) => {
    if (!selected) return;
    if (direction < 0 && change > 0)
      setLocation({ id: selected.id, change: change - 1 });
    else if (direction > 0 && change < lastChange)
      setLocation({ id: selected.id, change: change + 1 });
    else {
      const target = direction < 0 ? previous : next;
      if (target)
        setLocation({ id: target.id, change: direction < 0 ? -1 : 0 });
    }
  };
  useEffect(() => {
    if (selected?.section !== "chapters") return;
    if (
      !selected.entry.afterNodes ||
      (current && current.branch.from === current.branch.to)
    )
      setSide("main");
    else if (
      !selected.entry.beforeNodes ||
      (current && current.main.from === current.main.to)
    )
      setSide("branch");
  }, [selected, current]);
  const label = (item: ComparisonViewEntry) =>
    item.section === "chapters"
      ? t("editor.branches.compare_chapter", { id: item.entry.key })
      : `${sectionLabel(item.section)} · ${item.section === "images" ? item.entry.key.slice(0, 10) : item.entry.key}`;
  const totalChanges = comparison
    ? comparison.summary.added +
      comparison.summary.removed +
      comparison.summary.modified
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-tour="branch-comparison-dialog"
        className="flex h-[92dvh] w-[calc(100vw-24px)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[96vw]"
        style={viewport}
      >
        <DialogHeader className="shrink-0 border-b px-5 py-3 pr-12">
          <DialogTitle className="truncate text-base leading-snug">
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {description || t("editor.branches.compare_description")}
          </DialogDescription>
        </DialogHeader>
        {controls}
        {stale && comparison && !loading && (
          <div
            data-comparison-stale
            role="status"
            className="flex shrink-0 items-center justify-between gap-3 border-b bg-muted px-4 py-2"
          >
            <p className="text-xs">{t("editor.branches.compare_stale")}</p>
            <Button size="sm" variant="outline" onClick={onRetry}>
              {t("editor.branches.compare_refresh")}
            </Button>
          </div>
        )}
        {loading ? (
          <p
            role="status"
            className="flex-1 p-10 text-center text-sm text-muted-foreground"
          >
            {t("editor.branches.comparing")}
          </p>
        ) : failed ? (
          <div
            role="alert"
            className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-sm"
          >
            <p className="text-destructive">{error || t("editor.branches.compare_failed")}</p>
            <Button variant="outline" onClick={onRetry}>
              <RefreshCw className="size-4" />
              {t("forms.retry")}
            </Button>
          </div>
        ) : comparison ? (
          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <aside
              data-comparison-navigation
              className="flex shrink-0 flex-col border-b bg-muted/10 lg:w-72 lg:border-b-0 lg:border-r"
            >
              <div className="space-y-3 border-b p-3">
                <div
                  data-comparison-summary
                  className="grid grid-cols-3 gap-1.5"
                >
                  <SummaryStat
                    status="added"
                    value={comparison.summary.added}
                  />
                  <SummaryStat
                    status="removed"
                    value={comparison.summary.removed}
                  />
                  <SummaryStat
                    status="modified"
                    value={comparison.summary.modified}
                  />
                </div>
                <Button
                  variant={details ? "secondary" : "outline"}
                  size="sm"
                  className="w-full"
                  data-comparison-details
                  aria-pressed={details}
                  onClick={() => setDetails((value) => !value)}
                >
                  {t("editor.branches.compare_details")}
                </Button>
              </div>
              <div className="p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                <div className="flex items-center gap-2 lg:hidden">
                  <NativeSelect
                    wrapperClassName="min-w-0 flex-1"
                    aria-label={t("editor.branches.compare_changes")}
                    value={selected?.id ?? ""}
                    disabled={!selected}
                    onChange={(event) =>
                      setLocation({ id: event.target.value, change: 0 })
                    }
                  >
                    {!selected && (
                      <option value="">
                        {t("editor.branches.compare_changes")}
                      </option>
                    )}
                    {navigation.map((item) => (
                      <option key={item.id} value={item.id}>
                        {label(item)}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    disabled={change === 0 && !previous}
                    aria-label={t("editor.branches.compare_previous")}
                    onClick={() => move(-1)}
                  >
                    <ArrowLeft className="size-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    disabled={change === lastChange && !next}
                    aria-label={t("editor.branches.compare_next")}
                    onClick={() => move(1)}
                  >
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
                <div
                  className="hidden space-y-1 lg:block"
                  data-comparison-change-list
                >
                  <div className="flex items-center justify-between gap-2 px-2 pb-1">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("editor.branches.compare_changes")}
                    </p>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {totalChanges
                        ? `${navigation.filter((item) => item.changed).length}/${totalChanges}`
                        : "0/0"}
                    </span>
                  </div>
                  {navigation.map((item) => {
                    const active = item.id === selected?.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-comparison-change={item.id}
                        data-changed={item.changed || undefined}
                        aria-current={active ? "true" : undefined}
                        onClick={() =>
                          setLocation({ id: item.id, change: 0 })
                        }
                        className={`flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors ${
                          active
                            ? "bg-background shadow-sm ring-1 ring-foreground/10"
                            : "hover:bg-background/70"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 size-2 shrink-0 rounded-full ${
                            item.changed
                              ? item.entry.status === "added"
                                ? "bg-lime-500"
                                : item.entry.status === "removed"
                                  ? "bg-foreground"
                                  : "bg-muted-foreground"
                              : "bg-muted-foreground/30"
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-sm ${
                              active ? "font-medium" : ""
                            }`}
                          >
                            {label(item)}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {item.changed
                              ? t(
                                  `editor.branches.compare_status.${item.entry.status}`,
                                )
                              : t("editor.branches.compare_no_changes")}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  <div className="flex gap-2 px-2 pt-2">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={change === 0 && !previous}
                      aria-label={t("editor.branches.compare_previous")}
                      onClick={() => move(-1)}
                    >
                      <ArrowLeft className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={change === lastChange && !next}
                      aria-label={t("editor.branches.compare_next")}
                      onClick={() => move(1)}
                    >
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </aside>
            <section
              data-comparison-entry
              aria-label={selected ? label(selected) : undefined}
              className="flex min-h-0 min-w-0 flex-1 flex-col"
            >
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-sm font-medium">
                    {selected
                      ? label(selected)
                      : t("editor.branches.compare_empty")}
                  </p>
                  {selected?.changed && (
                    <Status status={selected.entry.status} />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t("editor.branches.compare_readonly")}
                </p>
              </div>
              {details && (
                <div
                  className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs"
                  data-comparison-detail-summary
                >
                  <span>
                    {t("editor.branches.compare_summary", comparison.summary)}
                  </span>
                  {selected?.changed && (
                    <Status status={selected.entry.status} />
                  )}
                </div>
              )}
              {selected ? (
                <>
                  {selected.changed && selected.entry.textUnchanged && (
                    <p className="shrink-0 border-b bg-muted px-4 py-2 text-xs">
                      {t("editor.branches.compare_formatting_only")}
                    </p>
                  )}
                  <div
                    className="grid shrink-0 grid-cols-2 border-b lg:hidden"
                    data-comparison-side-picker
                  >
                    {(["main", "branch"] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={side === value}
                        onClick={() => setSide(value)}
                        className={`truncate px-3 py-2 text-sm ${side === value ? "border-b-2 border-primary font-medium" : "text-muted-foreground"}`}
                      >
                        {value === "main" ? beforeLabel : afterLabel}
                      </button>
                    ))}
                  </div>
                  <div className="grid min-h-0 flex-1 grid-cols-1 divide-x lg:grid-cols-2">
                    {(["main", "branch"] as const).map((value) => (
                      <div
                        key={value}
                        data-comparison-pane={value}
                        className={`${side === value ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:flex`}
                      >
                        <header className="hidden shrink-0 border-b bg-background px-4 py-2 lg:block">
                          <p className="truncate text-sm font-medium">
                            {value === "main" ? beforeLabel : afterLabel}
                          </p>
                        </header>
                        <div
                          data-comparison-scroll={value}
                          className="min-h-0 flex-1 overflow-auto"
                        >
                          {selected.section === "chapters" ? (
                            (
                              value === "main"
                                ? selected.entry.beforeNodes
                                : selected.entry.afterNodes
                            ) ? (
                              <ComparisonChapter
                                key={`${selected.id}:${value}`}
                                model={comparison.sources[value]}
                                nodes={
                                  (value === "main"
                                    ? selected.entry.beforeNodes
                                    : selected.entry.afterNodes)!
                                }
                                chapterId={selected.entry.key}
                                side={value}
                                changed={blocks[value]}
                                inline={inline[value]}
                                focus={current?.[value]}
                                active={side === value}
                              />
                            ) : (
                              <p className="p-8 text-center text-sm text-muted-foreground">
                                {t("editor.branches.compare_empty")}
                              </p>
                            )
                          ) : (
                            <ValuePane
                              title={
                                value === "main" ? beforeLabel : afterLabel
                              }
                              value={
                                value === "main"
                                  ? selected.entry.before
                                  : selected.entry.after
                              }
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {details &&
                    selected.section === "chapters" &&
                    selected.changed &&
                    !selected.entry.textUnchanged && (
                      <Disclosure
                        className="max-h-48 shrink-0 overflow-y-auto border-t px-4 py-2"
                        label={t("editor.branches.compare_text_changes")}
                      >
                        <InlineDiff
                          before={selected.entry.beforeText ?? ""}
                          after={selected.entry.afterText ?? ""}
                        />
                      </Disclosure>
                    )}
                </>
              ) : (
                <p className="flex-1 p-10 text-center text-sm text-muted-foreground">
                  {t("editor.branches.compare_empty")}
                </p>
              )}
            </section>
          </div>
        ) : (
          <p
            role="status"
            className="flex-1 p-10 text-center text-sm text-muted-foreground"
          >
            {emptyMessage || t("editor.branches.compare_no_changes")}
          </p>
        )}
        <div
          data-comparison-footer
          className="flex shrink-0 items-center justify-between gap-3 border-t px-4 py-2"
        >
          <p role="status" className="text-xs text-muted-foreground">
            {t(
              comparison && !loading && !failed
                ? !totalChanges
                  ? "editor.branches.compare_no_changes"
                  : !details &&
                      navigation.filter((item) => item.changed).length <
                        totalChanges
                    ? "editor.branches.compare_other_changes"
                    : "editor.branches.compare_readonly"
                : "editor.branches.compare_readonly",
            )}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("common.close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ValuePane({ title, value }: { title: string; value?: string }) {
  return (
    <div className="min-w-0 p-3">
      <p className="mb-2 text-xs font-medium text-muted-foreground">{title}</p>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
        {value || t("editor.branches.compare_empty")}
      </pre>
    </div>
  );
}

function InlineDiff({ before, after }: { before: string; after: string }) {
  const segments = diffText(before, after);
  if (!segments.length)
    return (
      <p className="text-sm text-muted-foreground">
        {t("editor.branches.compare_empty")}
      </p>
    );
  return (
    <p
      className="whitespace-pre-wrap break-words"
      style={{
        fontFamily: '"Times New Roman", serif',
        fontSize: "12pt",
        lineHeight: 1.5,
        textAlign: "justify",
        textIndent: "1.27cm",
      }}
    >
      {segments.map((segment, index) =>
        segment.type === "added" ? (
          <ins
            key={index}
            className="rounded-sm bg-lime-400/25 text-inherit underline underline-offset-2"
          >
            {segment.text}
          </ins>
        ) : segment.type === "removed" ? (
          <del
            key={index}
            className="rounded-sm bg-foreground/10 text-inherit line-through"
          >
            {segment.text}
          </del>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </p>
  );
}
