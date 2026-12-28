import { useEffect, useRef } from "react";
import { ArrowLeft, Minus, Pencil, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CompareStatus } from "@/editor/storage/document-comparison";
import type { ComparisonStop, filterComparison } from "@/editor/storage/comparison-navigation";
import { t } from "@/utils/lang";

const statuses = {
  added: { icon: Plus, tone: "bg-emerald-100/70 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  removed: { icon: Minus, tone: "bg-rose-100/70 text-rose-800 dark:bg-rose-950 dark:text-rose-300" },
  modified: { icon: Pencil, tone: "bg-amber-100/80 text-amber-900 dark:bg-amber-950 dark:text-amber-300" },
};

export function ComparisonStatus({ status, compact }: { status: CompareStatus; compact?: boolean }) {
  const { icon: Icon, tone } = statuses[status];
  const label = t(`editor.branches.compare_status.${status}`);
  if (compact) return (
    <span title={label} className={`rounded-md p-1 ${tone}`}>
      <Icon className="size-3" />
      <span className="sr-only">{label}</span>
    </span>
  );
  return (
    <span title={label} className={`inline-flex shrink-0 items-center gap-1 rounded-md p-1 text-xs font-medium sm:px-2 ${tone}`}>
      <Icon className="size-3.5" />
      <span className="max-sm:sr-only">{label}</span>
    </span>
  );
}

export function ComparisonNavigation({
  panel, close, hasChanges, current, select, result, query, setQuery, filter, setFilter, clear,
}: {
  panel: boolean;
  close(): void;
  hasChanges: boolean;
  current?: ComparisonStop;
  select(stop: ComparisonStop): void;
  result: ReturnType<typeof filterComparison>;
  query: string;
  setQuery(value: string): void;
  filter?: CompareStatus;
  setFilter(value?: CompareStatus): void;
  clear(): void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel) back.current?.focus();
  }, [panel]);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [current?.item, panel, result]);
  return (
    <aside
      data-comparison-navigation
      className={`${panel ? "flex" : "hidden"} min-h-0 flex-1 flex-col bg-muted/25 lg:flex lg:w-64 lg:flex-none lg:border-r xl:w-72`}
    >
      <div className="shrink-0 space-y-3 border-b p-3">
        <div className="flex items-center gap-2">
          <Button ref={back} variant="ghost" size="icon-sm" className="lg:hidden" onClick={close} aria-label={t("back")}>
            <ArrowLeft />
          </Button>
          <h3 className="flex-1 font-semibold">
            {t(hasChanges ? "editor.branches.compare_changes" : "editor.branches.compare_section.chapters")}
          </h3>
          {hasChanges && !filter && !query && (
            <span className="text-xs tabular-nums text-muted-foreground">{result.matches.length}</span>
          )}
          {(filter || query) && (
            <Button variant="link" size="xs" onClick={clear}>{t("editor.branches.compare_clear")}</Button>
          )}
        </div>
        {hasChanges && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-muted-foreground" />
              <Input
                data-comparison-search
                className="bg-background pl-8 pr-7 text-sm"
                placeholder={t("editor.branches.compare_search")}
                aria-label={t("editor.branches.compare_search")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <Button variant="ghost" size="icon-xs" className="absolute right-1 top-1" onClick={() => setQuery("")} aria-label={t("editor.branches.compare_clear")}>
                  <X />
                </Button>
              )}
            </div>
            <div data-comparison-summary className="grid grid-cols-3 gap-1.5">
              {(["added", "removed", "modified"] as const).map((status) => {
                const { icon: Icon, tone } = statuses[status];
                const label = t(`editor.branches.compare_status.${status}`);
                return (
                  <button
                    type="button"
                    key={status}
                    data-comparison-count={status}
                    aria-pressed={filter === status}
                    onClick={() => setFilter(filter === status ? undefined : status)}
                    className={`flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] hover:ring-1 aria-pressed:ring-2 aria-pressed:ring-offset-1 ${tone}`}
                  >
                    <span className="flex items-center gap-1 text-sm font-semibold tabular-nums">
                      <Icon className="size-3.5" />{result.counts[status]}
                    </span>
                    {label}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
      <div data-comparison-change-list className="min-h-0 flex-1 overflow-y-auto p-2">
        {result.rows.map(([item, stops], index) => {
          const selected = item === current?.item;
          const status = stops.every((stop) => stop.status === stops[0].status)
            ? stops[0].status : undefined;
          const excerpt = selected ? current.excerpt : stops[0].excerpt;
          return (
            <div key={item.id}>
              {hasChanges && item.group !== result.rows[index - 1]?.[0].group && (
                <h4 className="px-2 pb-1.5 pt-3 text-xs font-medium text-muted-foreground">{item.group}</h4>
              )}
              <button
                ref={selected ? active : undefined}
                type="button"
                data-comparison-change={item.id}
                aria-current={selected || undefined}
                title={item.label}
                onClick={() => select(selected ? current : stops[0])}
                className="mb-1 flex w-full items-center gap-2 rounded-lg border border-transparent px-2 py-2 text-left hover:bg-muted aria-current:border-border aria-current:bg-background aria-current:font-medium aria-current:shadow-sm"
              >
                {status && <ComparisonStatus compact status={status} />}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 [overflow-wrap:anywhere]">{item.label}</span>
                  {excerpt && excerpt !== item.label && (
                    <span className="mt-0.5 line-clamp-2 text-xs font-normal leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                      {excerpt}
                    </span>
                  )}
                </span>
                {item.changed && item.section === "chapters" && (
                  <span className={`min-w-5 rounded-md px-1 text-center text-xs leading-5 tabular-nums ${selected ? "bg-foreground text-background" : "bg-muted text-muted-foreground"}`}>
                    {stops.length}
                  </span>
                )}
              </button>
            </div>
          );
        })}
        {!current && hasChanges && (
          <p className="p-4 text-center text-sm text-muted-foreground">{t("editor.branches.compare_empty_search")}</p>
        )}
      </div>
    </aside>
  );
}
