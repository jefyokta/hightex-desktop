import { EmptyState } from "@/components/dashboard/empty-state";
import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { FileWarning, RefreshCw } from "lucide-react";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Manager } from "@/editor/manager";
import { HighTexImporter } from "@/utils/import-v2";
import { toast } from "sonner";
import { Exporter } from "@/utils/htx/exporter";
import { DocumentList } from "@/components/local/document-list";
import type { DocumentMetadata } from "@/components/local/document-dialog";
import { Page, PageNotice } from "@/components/dashboard/page";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import { normalizeAuthorProfile } from "@/utils/document-profile";
import { liveQuery } from "dexie";
import { Link } from "react-router-dom";
import { useSubmissionOverview } from "@/context/submission-overview-context";
import { LocalSubmissionComparison } from "@/components/submission/local-submission-comparison";
import { DocumentCategoryChange } from "@/editor/storage/document-category-change";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";
import { CategoryPackageUnavailable } from "@/exception/category-package-error";
import { ShouldNotified } from "@/exception/interfaces/should-notified";

export const Dashboard = () => {
  useAppLanguage();
  const overview = useSubmissionOverview();
  const [compareDocument, setCompareDocument] = useState<string>();
  const revisionWork =
    !overview?.loading && overview?.result?.audience === "student"
      ? overview.result.studentRevisionWork
      : undefined;
  const [documents, setDocuments] = useState<HighTexDocument[]>([]);
  const [categories, setCategories] = useState<CategoryFormatSummary[]>([]);
  const [formats, setFormats] = useState<CategoryFormatListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [categoryError, setCategoryError] = useState(false);
  const alive = useRef(true);
  const revision = useRef(0);
  const db = HighTexDB.getInstance();

  const load = useCallback(async (background = false) => {
    const request = ++revision.current;
    if (!background) setLoading(true);
    setError(false);
    const api = useIPC("hightex").hightex;
    const [docs, types, choices] = await Promise.allSettled([
      db.documents.toArray(),
      api.categories(),
      api.categoryFormats(),
    ]);
    if (!alive.current || request !== revision.current) return;
    if (docs.status === "fulfilled") setDocuments(docs.value);
    else setError(true);
    setCategoryError(types.status === "rejected" || choices.status === "rejected");
    if (choices.status === "fulfilled") setCategories(choices.value.map(({ category }) => category));
    else if (types.status === "fulfilled") setCategories(types.value);
    if (choices.status === "fulfilled") setFormats(choices.value);
    setLoading(false);
  }, [db]);

  useEffect(() => {
    alive.current = true;
    void load();
    const offCategories = useIPC("hightex").hightex.onCategoriesChanged?.(
      () => void load(true),
    );
    // Imports and recovery copies are committed by another editor window.
    const documents = liveQuery(() => db.documents.toArray()).subscribe({
      next: (documents) => {
        setDocuments(documents);
        setError(false);
      },
      error: () => setError(true),
    });
    return () => {
      alive.current = false;
      offCategories?.();
      documents.unsubscribe();
    };
  }, [load]);

  const createDocument = async (metadata: DocumentMetadata, selection: CategoryFormatListItem) => {
    const categoryFormat = await DocumentCategoryFormat.prepare(
      { category: metadata.category, categoryFormat: selection.current?.identity },
      () => [],
    );
    const [profile, picture, format] = await Promise.all([
      useIPC("profile").profile.get(),
      useIPC("profile").profile.picture(),
      categoryFormat && DocumentCategoryFormat.readPinned({ category: metadata.category, categoryFormat }),
    ]);
    if (categoryFormat && !format) throw Error("Selected category format is unavailable");
    const variant = format?.category.variant ?? selection.category.variant;
    const doc: HighTexDocument = {
      ...metadata,
      id: crypto.randomUUID(),
      parentId: null,
      updatedAt: new Date(),
      profile: {
        ...normalizeAuthorProfile(profile)!,
        ...(variant === "intern"
          ? {
              advisorName: "",
              advisorNip: "",
              secondAdvisor: undefined,
              committee: {},
            }
          : {}),
        picture: picture
          ? new Blob([new Uint8Array(picture)], { type: "image/webp" })
          : undefined,
      },
      config: {
        consentDate: new Date(),
        validityDate: new Date(),
        statementDate: new Date(),
      },
      authorProfileMode: "workspace",
      ...(categoryFormat && { categoryFormat }),
    };
    await db.documents.put(doc);
    Manager.app.dispatch("document:updated", { document: doc });
    toast.success(t("dashboard.created"));
    try {
      await useIPC("editor").editor.open(doc.id);
    } catch {
      toast.error(t("dashboard.open_failed"));
    }
  };

  const importFromFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const toastId = toast.loading(t("common.importing"));
    try {
      const importer = await HighTexImporter.create(
        file,
        await useIPC("file").file.getPath(file),
      );
      await importer.open();
    } finally {
      toast.dismiss(toastId);
      event.target.value = "";
    }
  };

  const saveDocument = async (
    id: string,
    metadata: DocumentMetadata,
    original?: HighTexDocument,
  ) => {
    if (original && metadata.category !== original.category) {
      const selection = formats.find((item) => String(item.category.id) === metadata.category);
      if (!selection) throw Error("Unavailable category");
      await new DocumentCategoryChange(db).apply(original, selection, { ...original, ...metadata });
    } else {
      const current = await db.documents.get(id);
      if (!current) throw Error("Document unavailable");
      await db.updateDocumentDraft(
        { ...current, ...metadata },
        original,
        { keywords: true },
      );
    }
    toast.success(t("dashboard.saved"));
  };
  const deleteDocument = async (id: string) => {
    const ids = [id];
    const collect = async (parentId: string) => {
      const children = await db.documents
        .where("parentId")
        .equals(parentId)
        .toArray();
      for (const child of children) {
        await collect(child.id);
        ids.push(child.id);
      }
    };
    await collect(id);
    await Manager.deleteDocument(id);
    const remaining = await db.documents.bulkGet(ids);
    const deletedIds = ids.filter((_, index) => !remaining[index]);
    if (deletedIds.length) {
      Manager.app.dispatch("documents:deleted", { documentIds: deletedIds });
      toast.success(t("dashboard.deleted"));
    }
  };
  const deleteMany = async (ids: string[]) => {
    await Manager.deleteDocuments(...ids);
    const remaining = await db.documents.bulkGet(ids);
    return ids.filter((_, index) => !remaining[index]);
  };
  const exportDocument = async (id: string) => {
    const toastId = toast.loading(t("dashboard.exporting"));
    try {
      const result = await new Exporter(id, {
        format: "json",
        ext: "hightex",
      }).export();
      if (result.canceled) {
        toast.dismiss(toastId);
        return false;
      }
      toast.success(t("common.export_success"), { id: toastId });
      return true;
    } catch (error) {
      if (error instanceof CategoryPackageUnavailable || error instanceof ShouldNotified) {
        toast.error(t("dashboard.action_failed"), { id: toastId, description: error.description });
        return false;
      }
      toast.dismiss(toastId);
      throw error;
    }
  };

  if (loading || error)
    return (
      <Page
        tone="ink"
        title={t("dashboard.your_documents")}
        description={t("dashboard.documents_subtitle")}
      >
        {loading ? (
          <div role="status" className="workspace-list-box">
            <span className="sr-only">{t("dashboard.loading")}</span>
            {[60, 42, 54].map((width) => (
              <div key={width} aria-hidden="true" className="flex items-center gap-4 p-3 motion-safe:animate-pulse">
                <div className="size-5 rounded bg-[var(--input)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 rounded bg-[var(--input)]" style={{ width: `${width}%` }} />
                  <div className="h-2 w-1/4 rounded bg-[var(--input)]" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            role="alert"
            icon={<FileWarning />}
            title={t("dashboard.load_failed")}
            description={t("dashboard.load_failed_description")}
            action={
              <Button variant="secondary" onClick={() => void load()}>
                <RefreshCw />
                {t("dashboard.retry")}
              </Button>
            }
          />
        )}
      </Page>
    );

  return (
    <>
      <DocumentList
        notice={
          categoryError ? (
            <PageNotice
              action={
                <Button variant="secondary" onClick={() => void load()}>
                  {t("dashboard.retry")}
                </Button>
              }
            >
              {t("dashboard.categories_failed")}
            </PageNotice>
          ) : undefined
        }
        onCompareSubmission={
          overview?.result?.audience === "student"
            ? (document) => setCompareDocument(document.id)
            : undefined
        }
        primaryAction={
          revisionWork ? (
            <Button asChild className="workspace-primary">
              <Link
                data-document-next-work
                to={`/dashboard/submissions/${encodeURIComponent(revisionWork.documentId)}/${encodeURIComponent(revisionWork.submissionId)}?panel=revisions`}
              >
                {t("mentoring.work_revisions")}
              </Link>
            </Button>
          ) : undefined
        }
        documents={documents}
        categories={categories}
        formats={formats}
        onSave={saveDocument}
        onDelete={deleteDocument}
        onDeleteMany={deleteMany}
        onCreate={createDocument}
        onImport={importFromFile}
        onExport={exportDocument}
      />
      {compareDocument && (
        <LocalSubmissionComparison
          key={compareDocument}
          documentId={compareDocument}
          open
          onOpenChange={(open) => {
            if (!open) setCompareDocument(undefined);
          }}
        />
      )}
    </>
  );
};
