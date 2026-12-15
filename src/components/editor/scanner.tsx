import { useAppLanguage } from "@/hooks/use-app-language";
import { Disclosure } from "@/components/ui/disclosure";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Tabs } from "radix-ui";
import { ArrowUpRight, CircleCheck, Loader2, RotateCcw, ScanText, X } from "lucide-react";
import { textOf } from "@/utils/text-of";
import {
  plugins,
  type ScanResults,
  type ScanDiagnostic,
} from "@hightex/scanner";
import { useScan } from "@/hooks/use-scan";
import { useScannerNavigation } from "@/hooks/use-scanner-navigation";
import { diagnosticLocationKey } from "@/scanner/navigation";
import { Counter } from "tjsn-parser";
import { t } from "@/utils/lang";

type PunctuationIssue = ScanResults["punctuation"][number];
const visible = (s: string) => s.replace(/ /g, "·").replace(/\n/g, "↵");

function groupByChapter(issues: PunctuationIssue[]) {
  const groups = new Map<
    string,
    { chapter: PunctuationIssue["chapter"]; issues: PunctuationIssue[] }
  >();
  for (const issue of issues) {
    const group = groups.get(issue.chapter.id) ?? {
      chapter: issue.chapter,
      issues: [],
    };
    group.issues.push(issue);
    groups.set(issue.chapter.id, group);
  }
  return [...groups.values()];
}

function Finding({
  diagnostic,
  onSelect,
  children,
}: {
  diagnostic?: ScanDiagnostic;
  onSelect(diagnostic: ScanDiagnostic): void;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={!diagnostic}
        onClick={() => diagnostic && onSelect(diagnostic)}
        className="group flex w-full items-start gap-2 rounded-lg px-3 py-2.5 text-left text-xs transition-colors enabled:hover:bg-accent focus-visible:bg-accent"
      >
        <span className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
          {children}
        </span>
        {diagnostic && (
          <ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
        )}
      </button>
    </li>
  );
}

function ChapterGroup({
  chapter,
  issues,
  diagnostics,
  onSelect,
  initial,
}: {
  chapter: PunctuationIssue["chapter"];
  issues: PunctuationIssue[];
  diagnostics: Map<string, ScanDiagnostic>;
  onSelect(diagnostic: ScanDiagnostic): void;
  initial: boolean;
}) {
  const [open, setOpen] = useState(initial);
  return (
    <Disclosure
      open={open}
      onOpenChange={setOpen}
      triggerClassName="px-3 py-2 text-xs hover:bg-accent hover:text-foreground"
      label={
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-semibold" title={chapter.title}>
            {chapter.title}
          </span>
          <span className="tabular-nums text-muted-foreground">{issues.length}</span>
        </span>
      }
    >
      {open && (
        <ul className="py-1">
          {issues.map((issue, index) => {
            const key = diagnosticLocationKey({
              pluginId: "punctuation",
              chapterId: chapter.id,
              path: issue.path,
              range: issue.range,
            });
            return (
              <Finding key={index} diagnostic={diagnostics.get(key)} onSelect={onSelect}>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{issue.message}</span>
                  <span className="shrink-0 text-muted-foreground">Par. {issue.paragraph}</span>
                </span>
                <span className="block leading-relaxed text-muted-foreground">
                  {issue.excerpt.before}
                  <mark data-ui-tone="warning" className="rounded px-1 font-mono font-bold">
                    {visible(issue.excerpt.match)}
                  </mark>
                  {issue.excerpt.after}
                </span>
              </Finding>
            );
          })}
        </ul>
      )}
    </Disclosure>
  );
}

const ProgressBar = ({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) => (
  <div className="space-y-1.5">
    <div className="flex justify-between text-xs text-muted-foreground">
      <span className="truncate">{label}</span>
      <span>
        {done}/{total}
      </span>
    </div>
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={done}
      aria-valuemax={total}
      className="h-1 overflow-hidden rounded-full bg-accent"
    >
      <div
        className="h-full rounded-full bg-(--workspace-brand) motion-safe:transition-[width]"
        style={{ width: `${total ? (done / total) * 100 : 0}%` }}
      />
    </div>
  </div>
);

export const Scanner = () => {
  const [expand, setExpand] = useState(false);
  const language = useAppLanguage();
  const launcher = useRef<HTMLButtonElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const navigate = useScannerNavigation();
  const {
    run,
    cancel,
    status,
    current,
    completed,
    results,
    errors,
    diagnostics,
  } = useScan();
  const diagnosticIndex = useMemo(
    () =>
      new Map(diagnostics.map((item) => [diagnosticLocationKey(item), item])),
    [diagnostics],
  );

  const figures = results["unreferenced-figures"];
  const punctuationCount = results.punctuation?.length ?? 0;
  const chapters = useMemo(
    () => groupByChapter(results.punctuation ?? []),
    [results.punctuation],
  );

  const figureRows = useMemo(() => {
    if (!figures) return [];
    return [
      ...figures.images.map((graph) => ({
        graph,
        kind: t("usage.image"),
        label: graph.numbering,
        text: textOf(graph.text) || t("editor.inline.untitled"),
      })),
      ...figures.tables.map((graph) => ({
        graph,
        kind: t("usage.table"),
        label: graph.numbering,
        text: textOf(graph.text) || t("editor.inline.untitled"),
      })),
      ...figures.equations.map((graph) => ({
        graph,
        kind: t("usage.equation"),
        label: graph.numbering,
        text: <code>{graph.latex}</code>,
      })),
      ...figures.headings.map((graph) => ({
        graph,
        kind: t("editor.inline.appendix"),
        label: Counter.getAlpha(Number(graph.numbering)),
        text: textOf(graph.text) || t("editor.inline.untitled"),
      })),
    ];
  }, [figures, language]);
  const figureCount = figureRows.length;
  const total = punctuationCount + figureCount;
  const scanning = status === "scanning";

  const summary = {
    idle: t("editor.inline.scanner_idle"),
    scanning: t("editor.inline.scanner_scanning"),
    done: total
      ? t("editor.inline.scanner_findings", { count: total })
      : t("editor.inline.scanner_no_issues"),
    cancelled: t("editor.inline.scanner_cancelled", { count: total }),
    failed: t("editor.inline.scanner_failed", { count: total }),
  }[status];

  const select = (diagnostic: ScanDiagnostic) => {
    setExpand(false);
    void navigate(diagnostic);
  };

  const toggle = (open: boolean) => {
    setExpand(open);
    requestAnimationFrame(() => (open ? action : launcher).current?.focus());
  };

  const hasBoth = punctuationCount > 0 && figureCount > 0;
  const ScanIcon = status === "idle" ? ScanText : RotateCcw;

  return (
    <div className="writing-context writing-scanner fixed right-5 bottom-5 z-40">
      <button
        ref={launcher}
        type="button"
        hidden={expand}
        onClick={() => toggle(true)}
        aria-expanded={expand}
        aria-label={t("editor.inline.open_scanner")}
        aria-description={summary}
        title={t("editor.inline.open_scanner")}
        className="relative grid size-10 place-items-center rounded-xl bg-(--workspace-contrast) text-(--workspace-contrast-ink) transition-colors hover:bg-(--workspace-brand) hover:text-(--workspace-brand-ink)"
      >
        {scanning ? (
          <Loader2 size={18} className="motion-safe:animate-spin" />
        ) : (
          <ScanText size={18} />
        )}
        {!scanning && total > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-(--workspace-brand) px-1 text-center text-xs leading-5 font-semibold text-(--workspace-brand-ink)">
            {total}
          </span>
        )}
      </button>

      <section
        hidden={!expand}
        aria-label={t("editor.inline.scanner")}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            toggle(false);
          }
        }}
        className="flex max-h-[min(70dvh,34rem)] w-96 max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl text-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
      >
        <header className="flex shrink-0 items-center gap-2 p-3 pl-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold">{t("editor.inline.scanner")}</h2>
            <p role="status" className="mt-0.5 text-xs text-muted-foreground">
              {status === "done" && !total && (
                <CircleCheck aria-hidden className="mr-1 inline size-3.5 text-(--workspace-success)" />
              )}
              {summary}
            </p>
          </div>
          <button
            ref={action}
            type="button"
            onClick={scanning ? cancel : run}
            className="scanner-action flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
            data-primary={!scanning && !hasBoth}
          >
            {!scanning && <ScanIcon size={14} />}
            {scanning
              ? t("editor.inline.cancel")
              : status === "idle"
                ? t("editor.inline.start_scan")
                : t("editor.inline.scanner_rescan")}
          </button>
          <button
            type="button"
            onClick={() => toggle(false)}
            aria-label={t("editor.inline.close")}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X size={16} />
          </button>
        </header>

        {scanning && (
          <div className="px-4 pb-4">
            <ProgressBar
              done={completed}
              total={plugins.length}
              label={current ?? t("editor.inline.scanner_preparing")}
            />
          </div>
        )}
        {errors.length > 0 && (
          <div role="alert" className="max-h-28 shrink-0 space-y-1 overflow-y-auto px-3 pb-3">
            {errors.map((error, index) => (
              <p key={index} data-ui-tone="danger" className="rounded-md p-2 text-xs [overflow-wrap:anywhere]">
                {error.id !== "*" && <b>{error.id}: </b>}
                {error.message}
              </p>
            ))}
          </div>
        )}

        {!scanning && total > 0 && (
          <Tabs.Root
            defaultValue={punctuationCount ? "punctuation" : "figures"}
            className="flex min-h-0 flex-col gap-2 px-2 pb-2 data-[multiple=true]:h-96"
            data-multiple={hasBoth}
          >
            {hasBoth ? (
              <Tabs.List aria-label={summary} className="flex gap-1">
                <Tabs.Trigger value="punctuation">
                  {t("editor.inline.punctuation")} <span>{punctuationCount}</span>
                </Tabs.Trigger>
                <Tabs.Trigger value="figures">
                  {t("editor.inline.unreferenced")} <span>{figureCount}</span>
                </Tabs.Trigger>
              </Tabs.List>
            ) : (
              <h3 className="px-2 text-xs font-medium">
                {t(punctuationCount ? "editor.inline.punctuation" : "editor.inline.unreferenced")}
              </h3>
            )}
            <Tabs.Content
              value="punctuation"
              aria-label={t("editor.inline.punctuation")}
              className="space-y-1"
            >
              {chapters.map(({ chapter, issues }, index) => (
                <ChapterGroup
                  key={chapter.id}
                  chapter={chapter}
                  issues={issues}
                  diagnostics={diagnosticIndex}
                  onSelect={select}
                  initial={index === 0}
                />
              ))}
            </Tabs.Content>
            <Tabs.Content value="figures" aria-label={t("editor.inline.unreferenced")}>
              <ul>
                {figureRows.map(({ graph, kind, label, text }) => {
                  const key = diagnosticLocationKey({
                    pluginId: "unreferenced-figures",
                    chapterId: graph.chapterId,
                    path: graph.path,
                  });
                  return (
                    <Finding key={key} diagnostic={diagnosticIndex.get(key)} onSelect={select}>
                      <span className="block font-medium">{kind} {label}</span>
                      <span className="line-clamp-2 text-muted-foreground">{text}</span>
                    </Finding>
                  );
                })}
              </ul>
            </Tabs.Content>
          </Tabs.Root>
        )}
      </section>
    </div>
  );
};
