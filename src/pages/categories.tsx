import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Download, FileText, RefreshCw } from "lucide-react";
import { liveQuery } from "dexie";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardDescription } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useIPC } from "@/hooks/use-ipc";
import { cn } from "@/lib/utils";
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
  const [packageProgress, setPackageProgress] = useState<CategoryPackageProgress>();
  const [result, setResult] = useState<{ message: LocaleKey; failed?: boolean; name?: string }>();
  const generation = useRef(0);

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
    const unsubscribe = useIPC("hightex").hightex.onCategoriesChanged?.(() => void load());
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
      setBusy(undefined);
    }
  };

  const apply = async ({ category, update }: CategoryFormatListItem) => {
    if (!update) return;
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
      setPackageProgress(undefined);
      setBusy(undefined);
    }
  };

  const byCategory = new Map<string, HighTexDocument[]>();
  for (const entry of documents ?? []) {
    const group = byCategory.get(entry.category);
    if (group) group.push(entry);
    else byCategory.set(entry.category, [entry]);
  }

  const selected = list?.find(({ category }) => String(category.id) === params.get("category")) ?? list?.[0];
  const dateFormat = new Intl.DateTimeFormat(language === "id" ? "id-ID" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="space-y-6" data-category-page>
      <PageHeader
        title={t("settings.categories.title")}
        description={t("category_page.description")}
        actions={
          <Button variant="outline" disabled={busy !== undefined} onClick={() => void check()}>
            <RefreshCw className={busy === "checking" ? "animate-spin" : undefined} />
            {t(busy === "checking" ? "settings.categories.checking" : "settings.categories.check")}
          </Button>
        }
      />
      {result && (
        <p role={result.failed ? "alert" : "status"} className={cn(
          "rounded-lg border px-4 py-3 text-sm",
          result.failed ? "border-destructive/40 text-destructive" : "text-muted-foreground",
        )}>
          {t(result.message, { name: result.name })}
        </p>
      )}
      {loadFailed && <p role="alert" className="text-sm text-destructive">{t("settings.categories.load_failed")}</p>}
      {!list && !loadFailed && <p role="status" className="text-sm text-muted-foreground">{t("common.loading")}</p>}
      {list?.length === 0 && <p className="text-sm text-muted-foreground">{t("settings.categories.empty")}</p>}
      {selected && list && (
        <div className="grid items-start gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <NativeSelect
            aria-label={t("settings.categories.title")}
            value={String(selected.category.id)}
            onChange={(event) => setParams({ category: event.target.value }, { replace: true })}
            wrapperClassName="lg:hidden"
          >
            {list.map(({ category }) => (
              <option key={category.id} value={category.id}>
                {[category.name, t(`common.${category.variant}`), category.academicScope?.slug].filter(Boolean).join(" · ")}
              </option>
            ))}
          </NativeSelect>
          <nav aria-label={t("settings.categories.title")} className="hidden rounded-xl border bg-card p-1.5 lg:block">
            <ul className="space-y-0.5">
              {list.map(({ category, update }) => {
                const active = category.id === selected.category.id;
                return (
                  <li key={category.id}>
                    <Link
                      to={{ search: `?category=${category.id}` }}
                      replace
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                        active && "bg-muted",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium">{category.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[t(`common.${category.variant}`), category.academicScope?.slug].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {documents && <span className="tabular-nums text-xs text-muted-foreground">{byCategory.get(String(category.id))?.length ?? 0}</span>}
                      {update && <Download className="size-3.5 shrink-0 text-muted-foreground" aria-label={t("settings.categories.available", { version: update.resourceVersion })} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <CategoryDetails
            item={selected}
            documents={documents && (byCategory.get(String(selected.category.id)) ?? [])}
            documentsFailed={documentsFailed}
            dateFormat={dateFormat}
            busy={busy}
            packageProgress={packageProgress?.identity.digest === selected.update?.digest ? packageProgress : undefined}
            onApply={() => void apply(selected)}
          />
        </div>
      )}
    </div>
  );
}

function CategoryDetails({
  item: { category, current, update, createdAt, directoryUpdatedAt },
  documents,
  documentsFailed,
  dateFormat,
  busy,
  packageProgress,
  onApply,
}: {
  item: CategoryFormatListItem;
  documents?: HighTexDocument[];
  documentsFailed: boolean;
  dateFormat: Intl.DateTimeFormat;
  busy?: "checking" | number;
  packageProgress?: CategoryPackageProgress;
  onApply: () => void;
}) {
  const dates: { label: LocaleKey; value?: string }[] = [
    { label: "category_page.created_at", value: createdAt },
    { label: "category_page.directory_updated_at", value: directoryUpdatedAt },
    { label: "category_page.format_updated_at", value: update ? update.publishedAt : current?.publishedAt },
    { label: "category_page.downloaded_at", value: current?.downloadedAt },
  ];
  const versions = current
    ? t(current.bundled ? "settings.categories.bundled" : "settings.categories.current", { version: current.identity.resourceVersion })
    : t("settings.categories.directory");
  const minimum = update?.minDesktopVersion;
  const requiresDesktopUpdate = minimum && !CategoryDesktopVersion.supports(minimum);

  return (
    <div className="min-w-0 space-y-5">
      <Card>
        <CardHeader className="gap-3 sm:flex sm:justify-between">
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-muted-foreground">{t(`common.${category.variant}`)}</p>
            <h2 className="break-words text-xl font-semibold">{category.name}</h2>
            {category.academicScope && (
              <p className="text-sm text-muted-foreground">
                {category.academicScope.studyProgram} · {category.academicScope.institution}
              </p>
            )}
            {category.description && <CardDescription>{category.description}</CardDescription>}
          </div>
          {requiresDesktopUpdate ? <CategoryDesktopUpdateButton /> : update && (
            <Button
              size="sm"
              variant="outline"
              className="w-fit shrink-0"
              disabled={busy !== undefined}
              onClick={onApply}
              aria-label={t("settings.categories.install_named", { name: category.name, version: update.resourceVersion })}
            >
              {busy === category.id ? <RefreshCw className="animate-spin" /> : <Download />}
              {t(busy === category.id ? "settings.categories.installing" : "settings.categories.install")}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {requiresDesktopUpdate && (
            <p className="text-sm text-muted-foreground">
              {t("category_page.desktop_update_required", { version: minimum })}
            </p>
          )}
          {busy === category.id && packageProgress && (
            <div className="rounded-lg bg-muted/60 p-3">
              <CategoryPackageTransfer progress={packageProgress} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{versions}</Badge>
            {update && <Badge variant="secondary">{t("settings.categories.available", { version: update.resourceVersion })}</Badge>}
          </div>
          <dl className="grid gap-x-5 gap-y-4 border-t pt-4 sm:grid-cols-2">
            {dates.map(({ label, value }) => {
              const date = value ? new Date(value) : undefined;
              return (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{t(label)}</dt>
                  <dd className="mt-1 text-sm">
                    {date && Number.isFinite(date.getTime())
                      ? <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
                      : t(label === "category_page.downloaded_at" && current?.bundled
                        ? "category_page.included" : "category_page.date_unavailable")}
                  </dd>
                </div>
              );
            })}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="text-base font-semibold">{t("category_page.documents")}</h2>
          {documents && <CardDescription>{t("category_page.document_count", { count: documents.length })}</CardDescription>}
        </CardHeader>
        <CardContent>
          {documentsFailed ? (
            <p role="alert" className="text-destructive">{t("category_page.documents_failed")}</p>
          ) : !documents ? (
            <p role="status" className="text-muted-foreground">{t("common.loading")}</p>
          ) : documents.length === 0 ? (
            <p className="text-muted-foreground">{t("category_page.no_documents")}</p>
          ) : (
            <ul className="divide-y border-t">
              {[...documents].sort((left, right) =>
                Number(right.updatedAt ?? 0) - Number(left.updatedAt ?? 0),
              ).map((doc) => (
                <li key={doc.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => void useIPC("editor").editor.open(doc.id, doc.file).catch(() => toast.error(t("dashboard.action_failed")))}
                  >
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 break-words">
                      <ParsedItalic text={doc.title || t("common.untitled_document")} />
                      {doc.parentId && <span className="block text-xs text-muted-foreground">{doc.branchName || t("editor.branches.branch")}</span>}
                    </span>
                    <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
