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

function Status({ status }: { status: "added" | "removed" | "modified" }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-1 text-xs ${
        status === "added"
          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : status === "removed"
            ? "bg-red-500/10 text-red-700 dark:text-red-300"
            : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
      }`}
    >
      {t(`editor.branches.compare_status.${status}`)}
    </span>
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
  const selected =
    entries.find((item) => item.id === location?.id) ??
    entries.find((item) => item.changed) ??
    entries[0];
  const index = selected ? entries.indexOf(selected) : -1;
  const previous = entries
    .slice(0, index)
    .reverse()
    .find((item) => item.changed);
  const next = entries.slice(index + 1).find((item) => item.changed);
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
            className="flex shrink-0 items-center justify-between gap-3 border-b bg-amber-500/10 px-4 py-2"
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
            <p>{error || t("editor.branches.compare_failed")}</p>
            <Button variant="outline" onClick={onRetry}>
              <RefreshCw className="size-4" />
              {t("forms.retry")}
            </Button>
          </div>
        ) : comparison ? (
          <>
            <div
              data-comparison-navigation
              className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2"
            >
              <NativeSelect
                wrapperClassName="min-w-0 flex-1 sm:max-w-64"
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
                {entries.map((item) => (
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
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                data-comparison-details
                aria-pressed={details}
                onClick={() => setDetails((value) => !value)}
              >
                {t("editor.branches.compare_details")}
              </Button>
            </div>
            {details && (
              <div
                className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs"
                data-comparison-detail-summary
              >
                <span>
                  {t("editor.branches.compare_summary", comparison.summary)}
                </span>
                {selected?.changed && <Status status={selected.entry.status} />}
              </div>
            )}
            {selected ? (
              <>
                {selected.changed && selected.entry.textUnchanged && (
                  <p className="shrink-0 border-b bg-amber-500/10 px-4 py-2 text-xs">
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
                <section
                  data-comparison-entry
                  aria-label={label(selected)}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <div className="grid min-h-0 flex-1 grid-cols-1 divide-x lg:grid-cols-2">
                    {(["main", "branch"] as const).map((value) => (
                      <div
                        key={value}
                        data-comparison-pane={value}
                        className={`${side === value ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:flex`}
                      >
                        <header className="hidden shrink-0 border-b px-4 py-2 lg:block">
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
                </section>
              </>
            ) : (
              <p className="flex-1 p-10 text-center text-sm text-muted-foreground">
                {t("editor.branches.compare_empty")}
              </p>
            )}
          </>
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
                ? !comparison.sections.length
                  ? "editor.branches.compare_no_changes"
                  : !details && !entries.some((item) => item.changed)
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
            className="rounded-sm bg-emerald-500/20 text-emerald-950 decoration-emerald-700 dark:text-emerald-100 dark:decoration-emerald-300"
          >
            {segment.text}
          </ins>
        ) : segment.type === "removed" ? (
          <del
            key={index}
            className="rounded-sm bg-red-500/15 text-red-900 line-through decoration-red-700 dark:text-red-100 dark:decoration-red-300"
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
