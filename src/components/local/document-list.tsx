import { useAppLanguage } from "@/hooks/use-app-language";
import { useIPC } from "@/hooks/use-ipc";
import { NativeSelect } from "@/components/ui/native-select";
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
  CheckSquare2,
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
import { PageHeader } from "@/components/dashboard/page-header";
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
  onCompareSubmission?: (document: HighTexDocument) => void;
  documents: HighTexDocument[];
  categories: Category[];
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
  const resumeTitle = resume?.title?.trim() || t("common.untitled_document");
  const recoveries = documents.filter((document) => document.recovery).length;
  const visible = useMemo(
    () => filterDocuments(listedDocuments, query, category, sort),
    [listedDocuments, query, category, sort],
  );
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
          variant="outline"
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
    <div className="space-y-7">
      <PageHeader
        eyebrow={t("workspace.tagline")}
        title={t("dashboard.your_documents")}
        description={t("dashboard.documents_subtitle")}
        actions={
          <>
            {showNextWork && primaryAction}
            {recoveries > 0 && (
              <Button variant="outline" onClick={() => setRecoveryOpen(true)}>
                <History />
                {t("recovery.title")}
                <span className="rounded-md bg-muted px-1.5 text-[11px] tabular-nums">
                  {recoveries}
                </span>
              </Button>
            )}
            <Button
              variant="outline"
              data-tour="document-import"
              disabled={busy}
              onClick={() => importRef.current?.click()}
            >
              <Import />
              {t("dashboard.import_from_file")}
            </Button>
            <Button
              className={showNextWork && primaryAction ? undefined : "workspace-primary"}
              variant={showNextWork && primaryAction ? "outline" : "default"}
              data-tour="document-create"
              disabled={busy}
              onClick={() => setDialog({ kind: "new", formats })}
            >
              <FilePlus2 />
              {t("dashboard.new_document")}
            </Button>
          </>
        }
      />
      {showNextWork && !primaryAction && resume && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="workspace-brand-icon grid size-9 shrink-0 place-items-center rounded-lg" aria-hidden="true">
              <FileText className="size-4" />
            </span>
            <p
              data-document-resume-title
              title={resumeTitle}
              className="min-w-0 truncate text-sm font-medium"
            >
              <ParsedItalic text={resumeTitle} />
            </p>
          </div>
          <Button
            type="button"
            data-document-resume={resume.id}
            aria-label={opening ? t("dashboard.opening_document") : t("dashboard.continue_document", { title: resumeTitle })}
            aria-busy={opening}
            disabled={busy}
            variant="outline"
            className="w-full gap-2 sm:w-auto sm:min-w-44"
            onClick={openRecent}
          >
            {opening ? t("dashboard.opening_document") : t("dashboard.continue_writing")}
            {opening ? (
              <Loader2 aria-hidden="true" className="motion-safe:animate-spin" />
            ) : (
              <ArrowRight aria-hidden="true" />
            )}
          </Button>
        </div>
      )}
      <RecoveryDialog open={recoveryOpen} onOpenChange={setRecoveryOpen} />
      <input
        ref={importRef}
        type="file"
        accept=".hightex"
        className="hidden"
        disabled={busy}
        onChange={(event) => void run(() => onImport(event))}
      />
      {documents.length > 0 && (
        <section
          data-tour="document-filters"
          className="space-y-4"
          aria-label={t("dashboard.filters")}
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
              <Input
                type="search"
                data-tour="document-search"
                value={query}
                disabled={busy}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("dashboard.search")}
                placeholder={t("dashboard.search")}
                className="h-10 rounded-xl bg-background pr-3 pl-10"
              />
            </div>
            <div className="flex gap-2">
              <NativeSelect
                data-tour="document-category"
                aria-label={t("dashboard.category")}
                disabled={busy}
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                wrapperClassName="min-w-0 flex-1 sm:w-44 sm:max-w-44"
                className="rounded-xl text-xs"
              >
                <option value="all">{t("dashboard.all_categories")}</option>
                {categories.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {item.name} · {t(`common.${item.variant}`)}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect
                data-tour="document-sort"
                aria-label={t("dashboard.sort")}
                disabled={busy}
                value={sort}
                onChange={(event) =>
                  setSort(event.target.value as DocumentSort)
                }
                wrapperClassName="min-w-0 flex-1 sm:w-44 sm:max-w-44"
                className="rounded-xl text-xs"
              >
                <option value="updated">{t("dashboard.sort_updated")}</option>
                <option value="title">{t("dashboard.sort_title")}</option>
                <option value="oldest">{t("dashboard.sort_oldest")}</option>
              </NativeSelect>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground" role="status">
              {t("dashboard.result_count", {
                count: visible.length,
                total: mainDocuments.length,
              })}
            </p>
            {!selectMode && (
              <Button
                variant="ghost"
                data-tour="document-select"
                size="sm"
                disabled={busy || !visible.length}
                onClick={() => {
                  clear();
                  setSelectMode(true);
                }}
              >
                <CheckSquare2 />
                {t("dashboard.select")}
              </Button>
            )}
          </div>
        </section>
      )}
      {selectMode && (
        <div
          data-tour="document-selection"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/40 p-3"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {selectionActions}
        </div>
      )}
      {listedDocuments.length === 0 ? (
        <div
          data-tour="document-empty"
          className="flex min-h-[45vh] flex-col items-center justify-center  px-6 py-16 text-center"
        >
          <span className="workspace-brand-icon mb-5 flex size-14 items-center justify-center rounded-2xl">
            <FileStack className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">
            {t("dashboard.empty_title")}
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {t("dashboard.no_documents")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button
              className="workspace-primary"
              onClick={() => setDialog({ kind: "new", formats })}
            >
              <FilePlus2 />
              {t("dashboard.new_document")}
            </Button>
            <Button variant="ghost" onClick={() => importRef.current?.click()}>
              {t("dashboard.import_from_file")}
            </Button>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div
          data-tour="document-no-results"
          className="flex min-h-64 flex-col items-center justify-center  p-8 text-center"
        >
          <SlidersHorizontal className="mb-4 size-6 text-muted-foreground" />
          <h2 className="font-medium">{t("dashboard.no_results")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("dashboard.try_filters")}
          </p>
          <Button
            variant="outline"
            className="mt-5"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
          >
            {t("dashboard.clear_filters")}
          </Button>
        </div>
      ) : (
        <div
          className="overflow-hidden border-t border-border/60"
          aria-label={t("dashboard.your_documents")}
        >
          {visible.map((doc) => (
            <Row
              key={doc.id}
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
          ))}
        </div>
      )}
      <p className="flex items-center justify-center gap-2 text-center text-[11px] text-muted-foreground">
        <span className="size-1 rounded-full bg-foreground/40" />
        {t("workspace.offline_ready")}
      </p>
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
          formats={dialog.kind === "new" ? dialog.formats : undefined}
          onClose={() => setDialog(null)}
          onSave={async (metadata, original) => {
            if (dialog.kind === "edit") return onSave(dialog.document.id, metadata, original);
            const selection = dialog.formats.find(({ category }) => String(category.id) === metadata.category);
            if (!selection) throw Error("Unavailable category");
            return onCreate(metadata, selection);
          }}
        />
      )}
    </div>
  );
};
