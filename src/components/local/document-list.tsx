import { useAppLanguage } from "@/hooks/use-app-language";
import { useIPC } from "@/hooks/use-ipc";
import { ListFilter } from "@/components/dashboard/list-filter";
import { Disclosure } from "@/components/ui/disclosure";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowRight,
  Download,
  FilePlus2,
  FileStack,
  FileText,
  Import,
  Loader2,
  SlidersHorizontal,
  Trash2,
  X,
  ListChecks,
  History,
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
import { ListSearch } from "@/components/dashboard/list-search";
import { t } from "@/utils/lang";
import {
  filterDocuments,
  recentDocuments,
  type DocumentSort,
} from "@/utils/document-list";
import { ParsedItalic } from "@/utils/parse-italic";
import { RecoveryDialog } from "./recovery-dialog";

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
  const showResume = showNextWork && !primaryAction && Boolean(resume);
  const highlightCreate = !showResume && (!showNextWork || !primaryAction);
  const resumeTitle = resume?.title?.trim() || t("common.untitled_document");
  const resumeMain = resume && documents.some((doc) => doc.parentId === resume.id);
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
  const hiddenSelection = mainDocuments.filter(
    (doc) => validSelection.includes(doc.id) && !visible.includes(doc),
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
      <span
        className="order-1 mr-auto text-sm font-medium sm:mr-0"
        role="status"
      >
        {t("dashboard.selected_count", { count: validSelection.length })}
      </span>
      {hiddenSelection.length > 0 && (
        <Disclosure
          className="order-4 w-full border-t pt-2"
          triggerClassName="text-[var(--workspace-warning)]"
          label={t("dashboard.hidden_selected", { count: hiddenSelection.length })}
          contentClassName="max-h-44 overflow-y-auto"
        >
          {hiddenSelection.map((doc) => (
            <label key={doc.id} className="flex items-center gap-2 p-2 text-sm wrap-anywhere">
              <Checkbox
                checked
                disabled={busy}
                onCheckedChange={() => toggleSelect(doc.id)}
              />
              <ParsedItalic text={doc.title || t("common.untitled_document")} />
            </label>
          ))}
        </Disclosure>
      )}
      <div className="order-3 flex w-full flex-wrap items-center gap-2 sm:order-2 sm:ml-auto sm:w-auto">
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
          {t("dashboard.export_hightex")}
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
      </div>
      <Button
        type="button"
        variant="secondary"
        size="icon-sm"
        className="order-2 sm:order-3"
        disabled={busy}
        aria-label={t("common.cancel")}
        onClick={cancelSelection}
      >
        <X />
      </Button>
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
              <span className="rounded-full bg-input px-1.5 text-[11px] tabular-nums">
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
      <section className="workspace-library min-w-0">
        {documents.length > 0 && (
          <div className="sticky top-0 z-10 bg-background pb-3">
            <section
              data-tour="document-filters"
              className="workspace-filters space-y-2"
              aria-label={t("dashboard.filters")}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-auto basis-56">
                  <ListSearch tour="document-search" value={query} disabled={busy} change={setQuery}
                    label={t("dashboard.search")} placeholder={t("dashboard.search_placeholder")} />
                </div>
                <div className="grid w-full min-w-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                  <div className="min-w-0 sm:w-48">
                    <ListFilter
                      tour="document-category"
                      label={t("dashboard.category")}
                      disabled={busy}
                      value={category}
                      onChange={value => { setCategory(value); document.getElementById("workspace-content")?.scrollTo(0, 0); }}
                      className="data-[size=default]:h-10"
                      options={[
                        { value: "all", label: t("dashboard.all_categories") },
                        ...formats.map(({ category: item }) => ({
                          value: String(item.id),
                          label: [...new Set([item.name, t(`common.${item.variant}`), item.academicScope?.slug])].filter(Boolean).join(" · "),
                        })),
                      ]}
                    />
                  </div>
                  <div className="min-w-0 sm:w-44">
                    <ListFilter<DocumentSort>
                      tour="document-sort"
                      label={t("dashboard.sort")}
                      disabled={busy}
                      value={sort}
                      onChange={value => { setSort(value); document.getElementById("workspace-content")?.scrollTo(0, 0); }}
                      className="data-[size=default]:h-10"
                      options={[
                        { value: "updated", label: t("dashboard.sort_updated") },
                        { value: "title", label: t("dashboard.sort_title") },
                        { value: "oldest", label: t("dashboard.sort_oldest") },
                      ]}
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <p role="status" className="tabular-nums text-muted-foreground">
                    {t("dashboard.result_count", { count: visible.length, total: mainDocuments.length })}
                  </p>
                  {!!visible.length && (category !== "all" || query.trim()) && (
                    <button type="button" disabled={busy} className="workspace-link py-1 font-medium hover:underline"
                      onClick={() => { setCategory("all"); setQuery(""); }}>
                      {t("dashboard.clear_filters")}
                    </button>
                  )}
                </div>
                {!selectMode && (
                  <Button
                    variant="secondary"
                    data-tour="document-select"
                    size="sm"
                    className="shrink-0"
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
            </section>
          </div>
        )}
        <div className="min-w-0 space-y-4">
          {selectMode && (
            <div
              data-tour="document-selection"
              className="workspace-card flex flex-wrap items-center gap-2 p-3"
            >
              {busy && <Loader2 className="order-4 size-4 animate-spin" />}
              {selectionActions}
            </div>
          )}
          {showResume && resume && (
            <section
              aria-label={t("dashboard.continue_writing")}
              className="workspace-resume flex flex-col gap-3 rounded-xl bg-(--workspace-soft) p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pr-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-lg bg-background text-(--workspace-brand-text)"
                  aria-hidden="true"
                >
                  <FileText className="size-4" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p
                    data-document-resume-title
                    title={resumeTitle}
                    className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere"
                  >
                    <ParsedItalic text={resumeTitle} />
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {resumeCategory ? (
                      [
                        resumeCategory.name,
                        resumeCategory.variant &&
                        resumeCategory.name !== t(`common.${resumeCategory.variant}`)
                          ? t(`common.${resumeCategory.variant}`)
                          : undefined,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    ) : (
                      t("dashboard.unavailable_category")
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                data-document-resume={resume.id}
                aria-label={
                  opening
                    ? t("dashboard.opening_document")
                    : t(resumeMain ? "dashboard.continue_main_document" : "dashboard.continue_document", { title: resumeTitle })
                }
                aria-busy={opening}
                disabled={busy}
                className="workspace-primary w-full shrink-0 gap-2 sm:w-auto sm:min-w-40"
                onClick={openRecent}
              >
                {opening
                  ? t("dashboard.opening_document")
                  : t(resumeMain ? "dashboard.continue_main" : "dashboard.continue_writing")}
                {opening ? (
                  <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="size-4" aria-hidden="true" />
                )}
              </Button>
            </section>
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
            <div
              className="workspace-list-box space-y-3"
              aria-label={t("dashboard.your_documents")}
            >
              {grouped.map((group) => (
                <section key={group.key} className="space-y-1">
                  {group.label && (
                    <div className="flex items-baseline gap-2 px-2 pt-1.5 pb-1">
                      <h2 className="workspace-eyebrow">{group.label}</h2>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {group.documents.length}
                      </span>
                    </div>
                  )}
                  {group.documents.map((doc) => (
                    <div key={doc.id} className="min-w-0">
                      <Row
                        doc={doc}
                        query={query}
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
                </section>
              ))}
            </div>
          )}
          <p className="px-1 text-xs text-muted-foreground">
            {t("workspace.offline_ready")}
          </p>
        </div>
      </section>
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
