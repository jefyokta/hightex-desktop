import { Disclosure } from "@/components/ui/disclosure";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronUp, ChevronDown, GitCompare, LockKeyhole, ListFilter, RefreshCw } from "lucide-react";
import { ComparisonNavigation, ComparisonStatus } from "./comparison-navigation";
import { ComparisonValue, describeComparison } from "./comparison-values";
import { ComparisonChapter } from "./comparison-chapter";
import { ComparisonPages } from "./comparison-pages";
import { useProtectedDialog } from "./protected-editing";
import { diffText } from "@/editor/storage/comparison-text";
import { comparisonNavigation, filterComparison, type ComparisonStop } from "@/editor/storage/comparison-navigation";
import { chapterInlineChanges } from "@/editor/storage/comparison-inline";
import type { CompareStatus, DocumentComparison } from "@/editor/storage/document-comparison";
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

export function DocumentComparisonDialog({
  open,
  onOpenChange,
  onReturnToEditor,
  comparison,
  loading,
  failed,
  stale = false,
  onRetry,
  title,
  beforeLabel,
  afterLabel,
  replacing = false,
  error,
  description,
  controls,
  action,
  emptyMessage,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  onReturnToEditor?(): void;
  comparison?: DocumentComparison;
  loading: boolean;
  failed: boolean;
  stale?: boolean;
  onRetry(): void;
  title: string;
  beforeLabel: string;
  afterLabel: string;
  replacing?: boolean;
  error?: string;
  description?: string;
  controls?: ReactNode;
  action?: ReactNode;
  emptyMessage?: string;
}) {
  useAppLanguage();
  const viewport = useDialogViewport();
  const [panel, setPanel] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef<() => void>();
  const protection = useProtectedDialog(
    open && comparison && onReturnToEditor ? "comparison" : undefined,
    () => {
      restore.current = onReturnToEditor;
      onOpenChange(false);
    },
  );
  const closePanel = () => {
    setPanel(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  useEffect(() => {
    if (!open || loading) setPanel(false);
  }, [open, loading]);
  useEffect(() => {
    if (!panel) return;
    const wide = window.matchMedia("(min-width: 64rem)");
    const reset = () => setPanel(false);
    wide.addEventListener("change", reset);
    return () => wide.removeEventListener("change", reset);
  }, [panel]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        {...protection.events}
        onCloseAutoFocus={event => {
          if (!restore.current) return;
          event.preventDefault();
          restore.current();
          restore.current = undefined;
        }}
        data-tour="branch-comparison-dialog"
        className="flex h-[92dvh] w-[calc(100vw-24px)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[96vw]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement).focus();
        }}
        onEscapeKeyDown={(event) => {
          if (panel) {
            event.preventDefault();
            closePanel();
          }
        }}
        style={viewport}
      >
        <DialogHeader className="shrink-0 flex-row items-center gap-2 border-b py-3 pl-4 pr-12">
          <GitCompare className="size-4 shrink-0" />
          <DialogTitle title={title} className="min-w-0 truncate text-sm leading-snug sm:text-base">
            {title}
          </DialogTitle>
          {action || <span className="ml-auto hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <LockKeyhole className="size-3.5" />
            {t("editor.branches.compare_readonly")}
          </span>}
          <DialogDescription className="sr-only">
            {description || t("editor.branches.compare_description")}
          </DialogDescription>
        </DialogHeader>
        {controls}
        {protection.message}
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
          <ComparisonViewer
            comparison={comparison}
            beforeLabel={beforeLabel}
            afterLabel={afterLabel}
            replacing={replacing}
            panel={panel}
            trigger={trigger}
            openPanel={() => setPanel(true)}
            closePanel={closePanel}
          />
        ) : (
          <p
            role="status"
            className="flex-1 p-10 text-center text-sm text-muted-foreground"
          >
            {emptyMessage || t("editor.branches.compare_no_changes")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ComparisonViewer({
  comparison, beforeLabel, afterLabel, replacing, panel, trigger, openPanel, closePanel,
}: {
  replacing: boolean;
  panel: boolean;
  trigger: React.RefObject<HTMLButtonElement>;
  openPanel(): void;
  closePanel(): void;
  comparison: DocumentComparison;
  beforeLabel: string;
  afterLabel: string;
}) {
  const language = useAppLanguage();
  const [location, setLocation] = useState<string>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CompareStatus>();
  const [full, setFull] = useState(false);
  const [side, setSide] = useState<"main" | "branch">("branch");
  const { stops, hasChanges } = useMemo(
    () => comparisonNavigation(comparison, describeComparison),
    [comparison, language],
  );
  const result = useMemo(() => filterComparison(stops, query, filter), [stops, query, filter]);
  const { matches } = result;
  const index = Math.max(0, matches.findIndex((stop) => stop.id === location));
  const current = matches[index];
  const item = current?.item;
  const chapter = item?.section === "chapters";
  const inline = useMemo(() =>
    chapterInlineChanges(
      item?.normalized?.main ?? [],
      item?.normalized?.branch ?? [],
      item?.blocks.changes ?? [],
    ), [item]);
  const clear = () => {
    setFilter(undefined);
    setQuery("");
  };
  const select = (stop: ComparisonStop) => {
    setLocation(stop.id);
    if (panel) closePanel();
  };
  useEffect(() => {
    if (current?.status === "removed") setSide("main");
    if (current?.status === "added") setSide("branch");
  }, [current]);
  useEffect(() => {
    const dialog = trigger.current?.closest<HTMLElement>('[role="dialog"]');
    if (!dialog) return;
    const keydown = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          !hasChanges || (event.key !== "ArrowDown" && event.key !== "ArrowUp") ||
          (event.target as Element).closest("select, textarea, [contenteditable=true]")) return;
      event.preventDefault();
      event.stopPropagation();
      const stop = matches[index + (event.key === "ArrowDown" ? 1 : -1)];
      if (stop) select(stop);
    };
    dialog.addEventListener("keydown", keydown);
    return () => dialog.removeEventListener("keydown", keydown);
  }, [hasChanges, matches, index, panel]);

  const labels = { main: beforeLabel, branch: afterLabel };
  const sides = ["main", "branch"] as const;
  const filtered = !!filter || !!query;
  return (
    <div className="flex min-h-0 flex-1">
      <ComparisonNavigation
        panel={panel} close={closePanel} hasChanges={hasChanges}
        current={current} select={select} result={result}
        query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} clear={clear}
      />
      <section
        data-comparison-entry
        aria-label={item?.label}
        className={`${panel ? "hidden" : "flex"} min-h-0 min-w-0 flex-1 flex-col lg:flex`}
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-2 py-2 sm:px-4">
          <Button
            ref={trigger}
            variant={filtered ? "default" : "outline"}
            size="icon"
            className="lg:hidden"
            data-comparison-menu
            aria-expanded={panel}
            aria-label={t("editor.branches.compare_changes")}
            onClick={openPanel}
          >
            <ListFilter />
          </Button>
          <div className="flex min-w-0 flex-1 items-center gap-2" aria-live="polite">
            <p className="min-w-0 truncate font-semibold" title={item?.label}>{item?.label}</p>
            {current?.status && <ComparisonStatus status={current.status} />}
          </div>
          {chapter && (current.range || comparison.review) && (
            <div className="flex rounded-lg bg-muted p-0.5 max-md:order-last max-md:w-full">
              {([false, true] as const).map((mode) => (
                <button
                  type="button"
                  key={String(mode)}
                  data-comparison-mode={mode ? "full" : "focus"}
                  aria-pressed={full === mode}
                  onClick={() => setFull(mode)}
                  className="flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                >
                  {t(mode ? comparison.review ? "editor.branches.pages" : "editor.branches.compare_full" : "editor.branches.compare_focus")}
                </button>
              ))}
            </div>
          )}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {hasChanges ? (
              <span
                role="status"
                data-comparison-progress
                aria-label={t("editor.branches.compare_progress", { index: current ? index + 1 : 0, total: matches.length })}
                className="mr-1 text-xs tabular-nums text-muted-foreground"
              >
                {current ? index + 1 : 0} / {matches.length}
              </span>
            ) : <span role="status" className="text-xs text-muted-foreground">{t("editor.branches.compare_no_changes")}</span>}
            {([-1, 1] as const).map((step) => {
              const target = matches[index + step];
              const label = t(step < 0 ? "editor.branches.compare_previous" : "editor.branches.compare_next");
              return (
                <Button
                  key={step}
                  variant="outline"
                  size="icon"
                  aria-label={label}
                  aria-keyshortcuts={step < 0 ? "Alt+ArrowUp" : "Alt+ArrowDown"}
                  title={`${label} (Alt + ${step < 0 ? "↑" : "↓"})`}
                  disabled={!hasChanges || !target}
                  onClick={() => select(target)}
                >
                  {step < 0 ? <ChevronUp /> : <ChevronDown />}
                </Button>
              );
            })}
          </div>
        </div>
        {current && item ? (
          <>
            {current.sameText && !(current.range && inline.contentChanges.has(current.range)) && (
              <p className="shrink-0 border-b bg-amber-500/10 px-4 py-2 text-xs">
                {t("editor.branches.compare_formatting_only")}
              </p>
            )}
            <div data-comparison-side-picker className="grid shrink-0 grid-cols-2 divide-x border-b">
              {sides.map((value) => {
                const label = labels[value];
                const role = replacing
                  ? t(value === "main" ? "editor.branches.current_main" : "editor.branches.incoming")
                  : t(value === "main" ? "editor.branches.compare_before" : "editor.branches.compare_after");
                const content = (
                  <>
                    {role !== label && (
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                        {item.changed && <span aria-hidden className={`size-2 rounded-sm ${value === "main" ? "bg-rose-500" : "bg-emerald-500"}`} />}
                        {role}
                      </span>
                    )}
                    <span className="truncate font-medium">{label}</span>
                  </>
                );
                return (
                  <div key={value} className="min-w-0" title={label}>
                    <div className="hidden items-baseline gap-2 px-4 py-2.5 lg:flex">{content}</div>
                    <button
                      type="button"
                      aria-pressed={side === value}
                      onClick={() => setSide(value)}
                      className="flex w-full flex-col items-start border-b-2 border-transparent px-3 py-1.5 text-muted-foreground aria-pressed:border-foreground aria-pressed:text-foreground lg:hidden [&>span]:max-w-full"
                    >
                      {content}
                    </button>
                  </div>
                );
              })}
            </div>
            {chapter && comparison.review && full ? (
              <ComparisonPages key={`pages-${item.id}`} comparison={comparison} current={current} inline={inline} side={side} />
            ) : <div className="grid min-h-0 flex-1 grid-cols-1 bg-muted/40 lg:grid-cols-2 lg:divide-x">
              {sides.map((value) => {
                const nodes = value === "main" ? item.entry.beforeNodes : item.entry.afterNodes;
                return (
                  <div key={value} data-comparison-pane={value} className={`${side === value ? "flex" : "hidden"} min-h-0 min-w-0 flex-col lg:flex`}>
                    <div key={item.id} data-comparison-scroll={value} tabIndex={0} className="min-h-0 flex-1 overflow-auto">
                      {!chapter ? (
                        <ComparisonValue item={item} side={value} />
                      ) : nodes?.length ? (
                        <ComparisonChapter
                          model={comparison.sources[value]}
                          nodes={nodes}
                          chapterId={item.entry.key}
                          side={value}
                          changed={item.blocks[value]}
                          inline={inline[value]}
                          focus={current.range?.[value]}
                          focused={!full && !!current.range}
                          onReveal={() => setFull(true)}
                        />
                      ) : (
                        <p data-comparison-absent className="m-4 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                          {t(nodes ? "editor.branches.compare_empty_chapter" : "editor.branches.compare_absent")}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>}
            {full && chapter && item.changed && !item.entry.textUnchanged && (
              <Disclosure key={item.id} className="max-h-40 shrink-0 overflow-y-auto border-t px-4 py-1.5" label={t("editor.branches.compare_text_changes")}>
                <InlineDiff before={item.entry.beforeText ?? ""} after={item.entry.afterText ?? ""} />
              </Disclosure>
            )}
          </>
        ) : hasChanges && (
          <div className="m-auto space-y-3 p-4 text-center">
            <p className="text-muted-foreground">{t("editor.branches.compare_empty_search")}</p>
            <Button variant="outline" size="sm" onClick={clear}>{t("editor.branches.compare_clear")}</Button>
          </div>
        )}
      </section>
    </div>
  );
}
function InlineDiff({ before, after }: { before: string; after: string }) {
  const segments = useMemo(() => diffText(before, after), [before, after]);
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
            className="rounded-sm bg-emerald-500/20 text-inherit underline underline-offset-2"
          >
            {segment.text}
          </ins>
        ) : segment.type === "removed" ? (
          <del
            key={index}
            className="rounded-sm bg-rose-500/20 text-inherit line-through"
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
