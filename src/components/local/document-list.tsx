import { useAppLanguage } from "@/hooks/use-app-language";
import { useIPC } from "@/hooks/use-ipc";
import { ListFilter } from "@/components/dashboard/list-filter";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Download,
  FilePlus2,
  FileStack,
  Import,
  Loader2,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  ListChecks,
  History,
  ArrowRight,
  FileText,
} from "lucide-react";
import {
  useId,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { Row } from "./rows";
import { DocumentDialog, type DocumentMetadata } from "./document-dialog";
import { Page } from "@/components/dashboard/page";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useMultiSelect } from "@/hooks/use-multi-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/utils/lang";
import {
  filterDocuments,
  recentDocuments,
  type DocumentSort,
} from "@/utils/document-list";
import { RecoveryDialog } from "./recovery-dialog";
import { ParsedItalic } from "@/utils/parse-italic";

interface Props {
  primaryAction?: ReactNode;
  notice?: ReactNode;
  onCompareSubmission?: (document: HighTexDocument) => void;
  documents: HighTexDocument[];
  categories: CategoryFormatSummary[];
  formats: CategoryFormatListItem[];
  onSave: (
    id: string,
    metadata: DocumentMetadata,
    original?: HighTexDocument,
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDeleteMany: (ids: string[]) => Promise<string[]>;
  onExport: (id: string) => Promise<boolean>;
  onImport: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  onCreate: (metadata: DocumentMetadata, selection: CategoryFormatListItem) => Promise<void>;
}

type DocumentDialogState =
  | { kind: "new"; formats: CategoryFormatListItem[] }
  | { kind: "edit"; document: HighTexDocument };

export const DocumentList = ({
  primaryAction,
  notice,
  onCompareSubmission,
  documents,
  categories,
  formats,
  onSave,
  onDelete,
  onDeleteMany,
  onExport,
  onImport,
  onCreate,
}: Props) => {
  useAppLanguage();
  const selectVisibleId = useId();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<DocumentSort>("updated");
  const [selectMode, setSelectMode] = useState(false);
  const [dialog, setDialog] = useState<DocumentDialogState | null>(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const pending = useRef(false);
  const importRef = useRef<HTMLInputElement>(null);
  const { selected, setSelected, clear, toggleSelect } =
    useMultiSelect<string>("documents");
  const listedDocuments = useMemo(
    () =>
      documents.filter((document) => !document.recovery || document.parentId),
    [documents],
  );
  const resume = useMemo(() => recentDocuments(documents)[0], [documents]);
  const showNextWork = !selectMode && !query.trim() && category === "all";
  const highlightCreate = !showNextWork || !primaryAction;
  const resumeTitle = resume?.title?.trim() || t("common.untitled_document");
  const resumeCategory = resume
    ? categories.find((item) => String(item.id) === String(resume.category))
    : undefined;
  const recoveries = documents.filter((document) => document.recovery).length;
  const visible = useMemo(
    () => filterDocuments(listedDocuments, query, category, sort),
    [listedDocuments, query, category, sort],
  );
  const grouped = useMemo(() => {
    if (sort !== "updated") {
      return [{ key: "all", label: undefined as string | undefined, documents: visible }];
    }
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const buckets: {
      key: string;
      label: string | undefined;
      documents: HighTexDocument[];
    }[] = [
      { key: "today", label: t("dashboard.group_today"), documents: [] },
      { key: "week", label: t("dashboard.group_week"), documents: [] },
      { key: "older", label: t("dashboard.group_older"), documents: [] },
    ];
    for (const doc of visible) {
      const time = doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0;
      if (Number.isFinite(time) && time >= startOfToday.getTime()) {
        buckets[0].documents.push(doc);
      } else if (Number.isFinite(time) && time >= weekStart) {
        buckets[1].documents.push(doc);
      } else {
        buckets[2].documents.push(doc);
      }
    }
    return buckets.filter((bucket) => bucket.documents.length > 0);
  }, [visible, sort]);
  const mainDocuments = listedDocuments.filter((doc) => !doc.parentId);
  const validSelection = selected.filter((id) =>
    mainDocuments.some((doc) => doc.id === id),
  );
  const allVisibleSelected =
    visible.length > 0 &&
    visible.every((doc) => validSelection.includes(doc.id));
  const cancelSelection = () => {
    clear();
    setSelectMode(false);
  };
  const run = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.error("Document action failed", error);
      toast.error(t("dashboard.action_failed"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const openRecent = () => {
    if (!resume) return;
    void run(async () => {
      setOpening(true);
      try {
        await useIPC("editor").editor.open(resume.id, resume.file);
      } finally {
        setOpening(false);
      }
    });
  };

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !dialog && !pending.current) {
        clear();
        setSelectMode(false);
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [dialog, clear]);

  const selectionActions = (
    <>
      <span className="text-sm font-medium" role="status">
        {t("dashboard.selected_count", { count: validSelection.length })}
      </span>
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center gap-2 px-1">
          <Checkbox
            id={selectVisibleId}
            disabled={busy || !visible.length}
            checked={
              allVisibleSelected
                ? true
                : visible.some((doc) => validSelection.includes(doc.id))
                  ? "indeterminate"
                  : false
            }
            onCheckedChange={() =>
              setSelected(
                allVisibleSelected
                  ? validSelection.filter(
                      (id) => !visible.some((doc) => doc.id === id),
                    )
                  : [
                      ...new Set([
                        ...validSelection,
                        ...visible.map((doc) => doc.id),
                      ]),
                    ],
              )
            }
          />
          <label htmlFor={selectVisibleId} className="cursor-pointer text-xs">
            {t(
              allVisibleSelected
                ? "dashboard.deselect_visible"
                : "dashboard.select_visible",
            )}
          </label>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy || !validSelection.length}
          onClick={() =>
            void run(async () => {
              for (const id of validSelection) {
                if (!(await onExport(id))) return;
              }
              cancelSelection();
            })
          }
        >
          <Download />
          {t("common.export")}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={busy || !validSelection.length}
          onClick={() =>
            void run(async () => {
              const deleted = await onDeleteMany(validSelection);
              const remaining = validSelection.filter(
                (id) => !deleted.includes(id),
              );
              setSelected(remaining);
              if (!remaining.length) setSelectMode(false);
            })
          }
        >
          <Trash2 />
          {t("dashboard.delete")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label={t("common.cancel")}
          onClick={cancelSelection}
        >
          <X />
        </Button>
      </div>
    </>
  );

  return (
    <Page
      tone="ink"
      title={t("dashboard.your_documents")}
      description={t("dashboard.documents_subtitle")}
      actions={
        <>
          {showNextWork && primaryAction}
          {recoveries > 0 && (
            <Button
              variant="secondary"
              onClick={() => setRecoveryOpen(true)}
            >
              <History />
              {t("recovery.title")}
              <span className="rounded-full bg-[var(--input)] px-1.5 text-[11px] tabular-nums">
                {recoveries}
              </span>
            </Button>
          )}
          <Button
            variant="secondary"
            data-tour="document-import"
            disabled={busy}
            onClick={() => importRef.current?.click()}
          >
            <Import />
            {t("dashboard.import_from_file")}
          </Button>
          <Button
            className={highlightCreate ? "workspace-primary" : undefined}
            variant={highlightCreate ? "default" : "secondary"}
            data-tour="document-create"
            disabled={busy}
            onClick={() => setDialog({ kind: "new", formats })}
          >
            <FilePlus2 />
            {t("dashboard.new_document")}
          </Button>
        </>
      }
    >
      {notice}
      <RecoveryDialog open={recoveryOpen} onOpenChange={setRecoveryOpen} />
      <input
        ref={importRef}
        type="file"
        accept=".hightex"
        className="hidden"
        disabled={busy}
        onChange={(event) => void run(() => onImport(event))}
      />
      <div className={documents.length ? "grid min-w-0 items-start gap-3 xl:gap-6 xl:grid-cols-[minmax(0,1fr)_16rem]" : undefined}>
        {documents.length > 0 && (
          <aside className="min-w-0 space-y-2 xl:col-start-2 xl:row-start-1 xl:sticky xl:top-0">
            <section
              data-tour="document-filters"
              className="workspace-filters flex flex-wrap items-center gap-2 pt-1.5 xl:flex-col xl:items-stretch xl:gap-3 xl:pt-2"
              aria-label={t("dashboard.filters")}
            >
              <h2 className="workspace-highlight hidden text-sm font-semibold xl:block">{t("dashboard.filters")}</h2>
              <div className="relative min-w-0 grow basis-44 xl:basis-auto">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                <Input
                  type="search"
                  data-tour="document-search"
                  value={query}
                  disabled={busy}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label={t("dashboard.search")}
                  title={t("dashboard.search")}
                  placeholder={t("dashboard.search_placeholder")}
                  className="h-9 rounded-md border-0 bg-muted pr-4 pl-9 focus-visible:ring-2"
                />
              </div>
              <div className="flex min-w-0 grow flex-wrap items-center gap-2 xl:flex-col xl:items-stretch xl:gap-3">
                <div className="min-w-36 flex-1">
                  <ListFilter
                    tour="document-category"
                    label={t("dashboard.category")}
                    disabled={busy}
                    value={category}
                    onChange={setCategory}
                    options={[
                      { value: "all", label: t("dashboard.all_categories") },
                      ...formats.map(({ category: item }) => ({
                        value: String(item.id),
                        label: [...new Set([item.name, t(`common.${item.variant}`), item.academicScope?.slug])].filter(Boolean).join(" · "),
                      })),
                    ]}
                  />
                </div>
                <div className="min-w-44 flex-1">
                  <ListFilter<DocumentSort>
                    tour="document-sort"
                    label={t("dashboard.sort")}
                    disabled={busy}
                    value={sort}
                    onChange={setSort}
                    options={[
                      { value: "updated", label: t("dashboard.sort_updated") },
                      { value: "title", label: t("dashboard.sort_title") },
                      { value: "oldest", label: t("dashboard.sort_oldest") },
                    ]}
                  />
                </div>
                {!selectMode && (
                  <Button
                    variant="ghost"
                    data-tour="document-select"
                    size="sm"
                    className="shrink-0 justify-start sm:justify-center"
                    disabled={busy || !visible.length}
                    onClick={() => {
                      clear();
                      setSelectMode(true);
                    }}
                  >
                    <ListChecks />
                    {t("dashboard.select")}
                  </Button>
                )}
              </div>
              <p role="status" className="w-full text-xs tabular-nums text-muted-foreground">
                {t("dashboard.result_count", { count: visible.length, total: mainDocuments.length })}
              </p>
            </section>
            {showNextWork && !primaryAction && resume && (
              <button
                type="button"
                data-document-resume={resume.id}
                aria-label={opening ? t("dashboard.opening_document") : t("dashboard.continue_document", { title: resumeTitle })}
                aria-busy={opening}
                disabled={busy}
                className="workspace-resume flex w-full bg-(--workspace-contrast)! items-center gap-2 rounded-lg px-3 py-3 xl:gap-4 xl:p-4 text-left transition-colors disabled:opacity-60"
                onClick={openRecent}
              >
                <span className="workspace-resume-art" aria-hidden="true">
                  <FileText className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 items-baseline gap-2 xl:block">
                  <span className="block shrink-0  text-xs font-semibold text-background xl:mb-1">
                    {opening ? t("dashboard.opening_document") : t("dashboard.continue_writing")}
                  </span>
                  <span data-document-resume-title title={resumeTitle} className="min-w-0 text-(--workspace-brand) text-sm font-semibold wrap-anywhere max-xl:truncate xl:line-clamp-2">
                    <ParsedItalic text={resumeTitle} />
                  </span>
                  <span className="mt-1 hidden  flex-wrap gap-2 text-xs  xl:flex text-background opacity-45 font-xs">
                    {resumeCategory ? (
                      <>
                        <span className="font-medium">
                          {resumeCategory.name}
                        </span>
                        {resumeCategory.variant && resumeCategory.name !== t(`common.${resumeCategory.variant}`) && (
                          <span className="font-medium">
                            {t(`common.${resumeCategory.variant}`)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span>{t("dashboard.unavailable_category")}</span>
                    )}
                  </span>
                </span>
                <span className="workspace-resume-play text-background!" aria-hidden="true">
                  {opening ? (
                    <Loader2 className="size-4 motion-safe:animate-spin" />
                  ) : (
                    <ArrowRight className="size-4" />
                  )}
                </span>
              </button>
            )}
          </aside>
        )}
        <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-start-1">
          {selectMode && (
            <div
              data-tour="document-selection"
              className="workspace-card flex flex-wrap items-center justify-between gap-3 p-3"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {selectionActions}
            </div>
          )}
          {listedDocuments.length === 0 ? (
            <div data-tour="document-empty">
              <EmptyState
                className="min-h-[45vh]"
                icon={<FileStack className="size-6" />}
                title={t("dashboard.empty_title")}
                description={t("dashboard.no_documents")}
                action={
                  <>
                    <Button
                      className="workspace-primary"
                      onClick={() => setDialog({ kind: "new", formats })}
                    >
                      <FilePlus2 />
                      {t("dashboard.new_document")}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => importRef.current?.click()}
                    >
                      {t("dashboard.import_from_file")}
                    </Button>
                  </>
                }
              />
            </div>
          ) : visible.length === 0 ? (
            <div data-tour="document-no-results">
              <EmptyState
                compact
                icon={<SlidersHorizontal className="size-5" />}
                title={t("dashboard.no_results")}
                description={t("dashboard.try_filters")}
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                      setCategory("all");
                    }}
                  >
                    {t("dashboard.clear_filters")}
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((group) => (
                <section key={group.key} className="workspace-list-box space-y-1.5">
                  {group.label && (
                    <div className="flex items-center gap-2 px-2">
                      <h2 className="text-base font-semibold ms-1 mt-1">
                        {group.label} 
                      </h2>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {group.documents.length}
                      </span>
                    </div>
                  )}
                  <div
                    className="workspace-document-list @container/list"
                    aria-label={t("dashboard.your_documents")}
                  >
                    {group.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="min-w-0"
                      >
                        <Row
                          doc={doc}
                          branches={documents.filter(
                            (branch) => branch.parentId === doc.id,
                          )}
                          categories={categories}
                          selected={validSelection.includes(doc.id)}
                          selectMode={selectMode}
                          disabled={busy}
                          onSelect={() => toggleSelect(doc.id)}
                          onEdit={() => setDialog({ kind: "edit", document: doc })}
                          onDelete={onDelete}
                          onExport={onExport}
                          onCompareSubmission={
                            onCompareSubmission ? () => onCompareSubmission(doc) : undefined
                          }
                        />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
          <p className="flex items-center justify-center gap-2 pt-1 text-center text-[11px] text-muted-foreground">
            {t("workspace.offline_ready")}
          </p>
        </div>
      </div>
      {dialog && (
        <DocumentDialog
          key={dialog.kind === "new" ? "new" : dialog.document.id}
          document={
            dialog.kind === "new"
              ? undefined
              : (documents.find((document) => document.id === dialog.document.id) ??
                dialog.document)
          }
          categories={categories}
          formats={dialog.kind === "new" ? dialog.formats : formats}
          onClose={() => setDialog(null)}
          onSave={async (metadata, original) => {
            if (dialog.kind === "edit") return onSave(dialog.document.id, metadata, original);
            const selection = dialog.formats.find(({ category }) => String(category.id) === metadata.category);
            if (!selection) throw Error("Unavailable category");
            return onCreate(metadata, selection);
          }}
        />
      )}
    </Page>
  );
};
