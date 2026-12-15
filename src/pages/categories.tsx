import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  Download,
  FileStack,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { liveQuery } from "dexie";
import { toast } from "sonner";
import { Page, PageNotice } from "@/components/dashboard/page";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useIPC } from "@/hooks/use-ipc";
import { t, type LocaleKey } from "@/utils/lang";
import { ParsedItalic } from "@/utils/parse-italic";
import { CategoryPackageTransfer } from "@/components/category/package-progress";
import { CategoryDesktopUpdateButton } from "@/components/category/desktop-update-button";
import { CategoryDesktopVersion } from "@/document-engine/category/desktop-version";

export function Categories() {
  const language = useAppLanguage();
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<CategoryFormatListItem[]>();
  const [documents, setDocuments] = useState<HighTexDocument[]>();
  const [documentsFailed, setDocumentsFailed] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<"checking" | number>();
  const [updatingAll, setUpdatingAll] = useState(false);
  const [packageProgress, setPackageProgress] = useState<CategoryPackageProgress>();
  const [result, setResult] = useState<{ message: LocaleKey; failed?: boolean; name?: string }>();
  const generation = useRef(0);
  const changing = useRef(false);

  const load = useCallback(async () => {
    const revision = ++generation.current;
    try {
      const formats = await useIPC("hightex").hightex.categoryFormats();
      if (revision !== generation.current) return;
      setList(formats);
      setLoadFailed(false);
    } catch {
      if (revision === generation.current) setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const unsubscribe = useIPC("hightex").hightex.onCategoriesChanged?.(() => {
      if (!changing.current) void load();
    });
    const offProgress = useIPC("hightex").hightex.onCategoryPackageProgress?.(setPackageProgress);
    const subscription = liveQuery(() => HighTexDB.getDocuments()).subscribe({
      next: (entries) => {
        setDocuments(entries);
        setDocumentsFailed(false);
      },
      error: () => setDocumentsFailed(true),
    });
    return () => {
      generation.current++;
      unsubscribe?.();
      offProgress?.();
      subscription.unsubscribe();
    };
  }, [load]);

  const check = async () => {
    changing.current = true;
    setBusy("checking");
    setResult(undefined);
    try {
      const { directory, formats } = await useIPC("hightex").hightex.refreshCategories();
      await load();
      setResult(directory && formats
        ? { message: "settings.categories.checked" }
        : { message: directory ? "settings.categories.formats_failed" :
          formats ? "settings.categories.directory_failed" : "settings.categories.failed", failed: true });
    } catch {
      setResult({ message: "settings.categories.failed", failed: true });
    } finally {
      changing.current = false;
      setBusy(undefined);
    }
  };

  const apply = async ({ category, update }: CategoryFormatListItem) => {
    if (!update) return;
    changing.current = true;
    setBusy(category.id);
    setPackageProgress(undefined);
    setResult(undefined);
    try {
      await useIPC("hightex").hightex.updateCategoryFormat(category.id, update.digest);
      await load();
      setResult({ message: "settings.categories.installed", name: category.name });
    } catch {
      await load();
      setResult({ message: "settings.categories.install_failed", failed: true, name: category.name });
    } finally {
      changing.current = false;
      setPackageProgress(undefined);
      setBusy(undefined);
    }
  };

  const updates = list?.filter((item) => item.update) ?? [];
  const applicableUpdates = updates.filter(
    ({ update }) =>
      !update?.minDesktopVersion ||
      CategoryDesktopVersion.supports(update.minDesktopVersion),
  );

  const applyAll = async () => {
    if (changing.current || !applicableUpdates.length) return;
    changing.current = true;
    setUpdatingAll(true);
    setResult(undefined);
    const installed: string[] = [];
    const failed: string[] = [];
    try {
      for (const { category, update } of applicableUpdates) {
        if (!update) continue;
        setBusy(category.id);
        setPackageProgress(undefined);
        try {
          await useIPC("hightex").hightex.updateCategoryFormat(
            category.id,
            update.digest,
          );
          installed.push(category.name);
        } catch {
          failed.push(category.name);
        } finally {
          setBusy(undefined);
        }
      }
      await load();
      if (failed.length) {
        setResult({
          message: installed.length
            ? "settings.categories.update_all_partial"
            : "settings.categories.update_all_failed",
          failed: true,
          name: failed.join(", "),
        });
      } else {
        setResult({ message: "settings.categories.updated_all" });
      }
    } finally {
      changing.current = false;
      setBusy(undefined);
      setUpdatingAll(false);
      setPackageProgress(undefined);
    }
  };

  const byCategory = new Map<string, HighTexDocument[]>();
  for (const entry of documents ?? []) {
    const group = byCategory.get(entry.category);
    if (group) group.push(entry);
    else byCategory.set(entry.category, [entry]);
  }

  const selected = list?.find(item => String(item.category.id) === params.get("category")) ?? list?.[0];
  const selectCategory = (id: string) => {
    if (id === String(selected?.category.id)) return;
    const next = new URLSearchParams(params);
    next.set("category", id);
    setParams(next, { replace: true });
  };
  const dateFormat = new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <Page
      tone="ink"
      data-category-page
      title={t("settings.categories.title")}
      description={t("category_page.description")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {applicableUpdates.length > 0 && (
            <Button
              className="workspace-primary"
              disabled={busy !== undefined || updatingAll}
              onClick={() => void applyAll()}
            >
              {updatingAll ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Download />
              )}
              {t(updatingAll
                ? "settings.categories.installing"
                : "settings.categories.update_all")}
            </Button>
          )}
          <Button
            data-tour="category-check"
            variant={applicableUpdates.length ? "secondary" : "default"}
            className={applicableUpdates.length ? undefined : "workspace-primary"}
            disabled={busy !== undefined || updatingAll}
            onClick={() => void check()}
          >
            <RefreshCw className={busy === "checking" ? "animate-spin" : undefined} />
            {t(busy === "checking" ? "settings.categories.checking" : "settings.categories.check")}
          </Button>
        </div>
      }
    >
      {result && (
        <PageNotice tone={result.failed ? "destructive" : "success"}>
          {t(result.message, { name: result.name })}
        </PageNotice>
      )}
      {loadFailed && (
        <PageNotice tone="destructive">
          {t("settings.categories.load_failed")}
        </PageNotice>
      )}
      {!list && !loadFailed && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
      {list?.length === 0 && (
        <EmptyState compact title={t("settings.categories.empty")} />
      )}
      {list && selected && (
        <div className="@container">
          <div className="grid items-start gap-5 @2xl:grid-cols-[minmax(0,1fr)_17rem]">
            <ul
              className="workspace-list-box min-w-0 space-y-1"
              aria-label={t("settings.categories.title")}
            >
              {list.map(item => {
                const id = String(item.category.id);
                return (
                  <CategoryRow
                    key={id}
                    item={item}
                    selected={item === selected}
                    onSelect={() => selectCategory(id)}
                    documents={documents && (byCategory.get(id) ?? [])}
                    documentsFailed={documentsFailed}
                    busy={busy}
                    updatingAll={updatingAll}
                    packageProgress={packageProgress?.identity.digest === item.update?.digest ? packageProgress : undefined}
                    onApply={() => void apply(item)}
                  />
                );
              })}
            </ul>
            <CategoryDetails item={selected} dateFormat={dateFormat} />
          </div>
        </div>
      )}
    </Page>
  );
}

function CategoryRow({
  item: { category, current, update },
  selected,
  onSelect,
  documents,
  documentsFailed,
  busy,
  updatingAll,
  packageProgress,
  onApply,
}: {
  item: CategoryFormatListItem;
  selected: boolean;
  onSelect: () => void;
  documents?: HighTexDocument[];
  documentsFailed: boolean;
  busy?: "checking" | number;
  updatingAll: boolean;
  packageProgress?: CategoryPackageProgress;
  onApply: () => void;
}) {
  const versions = current
    ? t(current.bundled ? "settings.categories.bundled" : "settings.categories.current", { version: current.identity.resourceVersion })
    : t("settings.categories.directory");
  const minimum = update?.minDesktopVersion;
  const requiresDesktopUpdate = minimum && !CategoryDesktopVersion.supports(minimum);

  const variant = t(`common.${category.variant}`);
  const scope = category.academicScope;

  return (
    <li
      data-category-id={category.id}
      className={`@container rounded-lg transition-colors ${selected ? "bg-background" : "hover:bg-muted"}`}
    >
      <div className="flex flex-col @lg:flex-row @lg:items-center">
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            data-tour="category-details"
            aria-current={selected ? "true" : undefined}
            aria-controls="category-details"
            onClick={onSelect}
            className="group flex w-full items-center gap-3 rounded-lg p-3 text-left"
          >
            <span className="workspace-row-art grid" aria-hidden="true">
              <FileStack className="size-5" />
            </span>
            <span className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-base font-semibold group-hover:underline">{category.name}</span>
                {category.name !== variant && <span className="text-xs text-muted-foreground">{variant}</span>}
              </span>
              {scope && (
                <span className="block text-sm text-muted-foreground">
                  {scope.studyProgram} · {scope.institution}
                </span>
              )}
              <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>{versions}</span>
                {update && <span className="workspace-highlight font-semibold">{t("settings.categories.available", { version: update.resourceVersion })}</span>}
              </span>
            </span>
          </button>
        </h2>
        <div className="flex flex-wrap items-center gap-2 pb-3 pr-3 pl-16 @lg:justify-end @lg:pb-0 @lg:pl-0">
          <CategoryDocuments
            category={category}
            documents={documents}
            failed={documentsFailed}
          />
          {requiresDesktopUpdate ? <CategoryDesktopUpdateButton /> : update && (
            <Button
              size="sm"
              className="workspace-primary w-fit shrink-0 rounded-full"
              disabled={busy !== undefined || updatingAll}
              onClick={onApply}
              aria-label={t("settings.categories.install_named", { name: category.name, version: update.resourceVersion })}
            >
              {busy === category.id ? <RefreshCw className="animate-spin" /> : <Download />}
              {t(busy === category.id ? "settings.categories.installing" : "settings.categories.install")}
            </Button>
          )}
        </div>
      </div>
      {requiresDesktopUpdate && (
        <p className="px-3 pb-3 text-sm text-muted-foreground">
          {t("category_page.desktop_update_required", { version: minimum })}
        </p>
      )}
      {busy === category.id && packageProgress && (
        <div className="px-3 pb-3">
          <CategoryPackageTransfer progress={packageProgress} />
        </div>
      )}
    </li>
  );
}

function CategoryDetails({
  item: { category, current, update, createdAt, directoryUpdatedAt },
  dateFormat,
}: {
  item: CategoryFormatListItem;
  dateFormat: Intl.DateTimeFormat;
}) {
  const variant = t(`common.${category.variant}`);
  const dates: { label: LocaleKey; value?: string }[] = [
    { label: "category_page.created_at", value: createdAt },
    { label: "category_page.directory_updated_at", value: directoryUpdatedAt },
    { label: "category_page.format_updated_at", value: update ? update.publishedAt : current?.publishedAt },
    { label: "category_page.downloaded_at", value: current?.downloadedAt },
  ];

  return (
    <aside
      id="category-details"
      aria-labelledby="category-name"
      className="workspace-category-details min-w-0 space-y-5 rounded-xl p-5 [overflow-wrap:anywhere]"
    >
      <header className="space-y-1.5" aria-live="polite">
        {category.name !== variant && <p className="workspace-eyebrow">{variant}</p>}
        <h2 id="category-name" className="workspace-highlight text-xl font-semibold tracking-tight">{category.name}</h2>
        {category.academicScope && (
          <p className="text-xs text-muted-foreground">{category.academicScope.slug}</p>
        )}
      </header>
      {category.description && (
        <p className="text-sm leading-relaxed">{category.description}</p>
      )}
      <dl className="grid grid-cols-2 gap-4 @2xl:grid-cols-1">
        {dates.map(({ label, value }) => {
          const date = value ? new Date(value) : undefined;
          return (
            <div key={label} className="min-w-0 break-words">
              <dt className="text-[11px] text-muted-foreground">{t(label)}</dt>
              <dd className="mt-1 text-sm font-medium">
                {date && Number.isFinite(date.getTime())
                  ? <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
                  : t(label === "category_page.downloaded_at" && current?.bundled
                    ? "category_page.included" : "category_page.date_unavailable")}
              </dd>
            </div>
          );
        })}
      </dl>
    </aside>
  );
}

function CategoryDocuments({
  category,
  documents,
  failed,
}: {
  category: CategoryFormatListItem["category"];
  documents?: HighTexDocument[];
  failed: boolean;
}) {
  const label = documents && !failed
    ? t("category_page.document_count", { count: documents.length })
    : t("category_page.view_documents");
  const title = [...new Set([
    category.name,
    t(`common.${category.variant}`),
    category.academicScope?.slug,
  ])].filter(Boolean).join(" · ");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          data-tour="category-documents"
          variant="secondary"
          size="sm"
          aria-label={`${label} · ${title}`}
        >
          <FileText />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent data-category-documents className="grid-rows-[auto_minmax(0,1fr)] max-h-[85vh] sm:max-w-xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{t("category_page.documents")}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {title}{documents && !failed && ` · ${label}`}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
          {failed ? (
            <p role="alert" className="text-destructive">{t("category_page.documents_failed")}</p>
          ) : !documents ? (
            <p role="status" className="text-muted-foreground">{t("common.loading")}</p>
          ) : documents.length === 0 ? (
            <EmptyState compact title={t("category_page.no_documents")} />
          ) : (
            <DocumentList documents={documents} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DocumentList({ documents }: { documents: HighTexDocument[] }) {
  const recent = [...documents].sort((left, right) =>
    Number(right.updatedAt ?? 0) - Number(left.updatedAt ?? 0),
  );
  return (
    <ul className="space-y-1">
      {recent.map((doc) => (
        <li key={doc.id}>
          <button
            type="button"
            className="workspace-list-row flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm font-medium"
            onClick={() => void useIPC("editor").editor.open(doc.id, doc.file).catch(() => toast.error(t("dashboard.action_failed")))}
          >
            <span className="workspace-row-art grid" aria-hidden="true">
              <FileText className="size-4" />
            </span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <ParsedItalic text={doc.title || t("common.untitled_document")} />
              {doc.parentId && <span className="mt-0.5 block break-words text-xs text-muted-foreground">{doc.branchName || t("editor.branches.branch")}</span>}
            </span>
            {doc.categoryFormat && <Badge variant="secondary">{doc.categoryFormat.resourceVersion}</Badge>}
            <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
      ))}
    </ul>
  );
}
