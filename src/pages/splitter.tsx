import { useIPC } from "@/hooks/use-ipc";
import { useConfig } from "@/hooks/use-config";
import { Page, PageNotice } from "@/components/dashboard/page";
import { Check, FileArchive, FileUp, FolderOpen, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Job, ProgressJob } from "@/components/splitter/progress";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { PDFDocument } from "pdf-lib";
import { ApplicationError } from "@/exception/interfaces/application-error";
import { strToU8, zipSync } from "fflate";
import { ShouldSilent } from "@/exception/should-silent";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { ParsedItalic } from "@/utils/parse-italic";
import { truncate } from "@/utils/truncate";
import { t } from "@/utils/lang";
import { generateDocumentPDF } from "@/document-export/generate";
import { paginationReport } from "@/editor/pagination/report-error";
import { ShouldReport } from "@/exception/should-report";
import { readSplitPlan, type SplitPlan } from "@/document-export/split-plan";
import { SplitPages } from "@/document-export/split-pages";

type MainDocument = {
  type: "pdf" | "hightex";
  file: File | null;
  document: HighTexDocument | null;
};

type SplitContext = {
  original: PDFDocument;
  privatePdf: PDFDocument;
  publicPdf: PDFDocument;
  plan: SplitPlan;
  publicCopy: SplitPages;
  privateCopy: SplitPages;
};

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function readPdf(file: File) {
  try {
    return await PDFDocument.load(await file.arrayBuffer());
  } catch (cause) {
    throw new Error(t("split.unreadable"), { cause });
  }
}

function PdfField({
  label,
  file,
  onSelect,
}: {
  label: string;
  file: File | null;
  onSelect(file: File | null): void;
}) {
  return (
    <div className="split-file flex min-w-0 items-center gap-1 rounded-lg border bg-background p-1">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
        <input
          type="file"
          accept="application/pdf,.pdf"
          aria-label={file ? t("split.replace", { label, name: file.name }) : label}
          className="sr-only"
          onChange={(event) => {
            const selected = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (selected) onSelect(selected);
          }}
        />
        {file ? <Check className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          : <FileUp className="size-4 shrink-0 text-muted-foreground" />}
        <span className="truncate" title={file?.name}>{file?.name ?? t("split.choose_pdf")}</span>
      </label>
      {file && (
        <Button type="button" variant="ghost" size="icon-sm"
          aria-label={t("split.remove", { label })} onClick={() => onSelect(null)}>
          <X />
        </Button>
      )}
    </div>
  );
}

const documents = [
  {
    key: "statement",
    stage: "split.merge_statement",
    progress: "split.merge_statement_progress",
    missing: "split.statement_required",
    title: "split.statement.title",
    description: "split.ensure_signed",
  },
  {
    key: "approval",
    stage: "split.merge_consent",
    progress: "split.merge_consent_progress",
    missing: "split.consent_required",
    title: "split.approval.title",
    description: "split.ensure_signed",
  },
  {
    key: "plagiarism",
    stage: "split.merge_plagiarism",
    progress: "split.merge_plagiarism_progress",
    missing: "split.plagiarism_required",
    title: "split.plagiarism.title",
    description: "split.ensure_signed_stamped",
  },
] as const;

export const Splitter = () => {
  const { config } = useConfig();
  const [docs, setDocs] = useState<HighTexDocument[] | null>();
  const [reload, setReload] = useState(0);
  const [started, setStarted] = useState(false);

  const [inputs, setInputs] = useState({
    statement: null as File | null,
    approval: null as File | null,
    plagiarism: null as File | null,

    doc: {
      type: "pdf",
      file: null,
      document: null,
    } as MainDocument,
  });

  const [error, setError] = useState<string>();
  const [savedPath, setSavedPath] = useState<string>();
  const [saving, setSaving] = useState(false);

  const change = (patch: Partial<typeof inputs>) => {
    setError(undefined);
    setSavedPath(undefined);
    setInputs((previous) => ({ ...previous, ...patch }));
  };

  useEffect(() => {
    let active = true;
    setDocs(undefined);
    void HighTexDB.getMainDocuments().then(
      (items) => { if (active) setDocs(items); },
      () => { if (active) setDocs(null); },
    );
    return () => { active = false; };
  }, [reload]);

  const jobs = useMemo<Job[]>(() => {
    const tasks: Job[] = [];

    if (inputs.doc.type === "hightex") {
      const selected = inputs.doc.document;
      tasks.push({
        name: t("split.compile_document"),
        task: async (
          _,
          setProgress: (progress: string) => void,
          signal: AbortSignal,
        ) => {
          if (!selected?.id) {
            throw new Error(t("split.document_not_selected"));
          }
          const { id, title } = selected;

          setProgress(
            t("split.compiling_document", {
              title: truncate(title, 10).replace("_", ""),
            }),
          );

          try {
            const buffer = await generateDocumentPDF(id, signal, {
              watermark: true,
            });
            return new File([new Uint8Array(buffer)], "document.pdf", {
              type: "application/pdf",
            });
          } catch (error) {
            throw paginationReport(error, "Kompilasi PDF Split") ?? error;
          }
        },
      });
    }

    tasks.push({
      name: t("split.reading_main_document"),
      task: async (
        file: File | undefined,
        setProgress: (progress: string) => void,
        signal: AbortSignal,
      ) => {
        if (!file) {
          file =
            inputs.doc.type === "pdf"
              ? (inputs.doc.file ?? undefined)
              : undefined;
        }

        if (!file) {
          throw new Error(t("split.main_document_not_found"));
        }

        setProgress(t("split.loading_document"));

        const pdf = await readPdf(file);
        signal.throwIfAborted();

        let plan: SplitPlan;
        try {
          setProgress(t("split.reading_metadata"));

          plan = readSplitPlan(pdf.getSubject(), pdf.getPageCount());
        } catch {
          throw new Error(t("split.invalid_pdf"));
        }
        const publicPdf = await PDFDocument.create(),
          privatePdf = await PDFDocument.create();
        const payload: SplitContext = {
          original: pdf,
          privatePdf,
          publicPdf,
          plan,
          publicCopy: new SplitPages(pdf, publicPdf),
          privateCopy: new SplitPages(pdf, privatePdf),
        };
        await payload.publicCopy.append(
          Array.from(
            { length: plan.cover.end - plan.cover.start + 1 },
            (_, index) => plan.cover.start - 1 + index,
          ),
        );
        return payload;
      },
    });

    for (const sheet of documents) {
      tasks.push({
        name: t(sheet.stage),
        task: async (
          context: SplitContext,
          setProgress: (progress: string) => void,
          signal: AbortSignal,
        ) => {
          const file = inputs[sheet.key];
          if (!file) throw new Error(t(sheet.missing));
          setProgress(t(sheet.progress));
          const pdf = await readPdf(file);
          signal.throwIfAborted();
          const [page] = await context.publicPdf.copyPages(pdf, [0]);
          context.publicPdf.addPage(page);
          return context;
        },
      });
    }

    tasks.push({
      name: t("split.generate_output"),
      task: async (
        context: SplitContext,
        setProgress: (progress: string) => void,
        signal: AbortSignal,
      ) => {
        const copyRange = async (
          range: { start: number; end: number },
          target: SplitPages,
          label: string,
        ) => {
          const total = range.end - range.start + 1;
          const pageIndexes: number[] = [];

          for (let page = range.start; page <= range.end; page++) {
            signal.throwIfAborted();
            pageIndexes.push(page - 1);

            const current = page - range.start + 1;

            setProgress(
              t("split.copying_page", {
                label,
                current,
                total,
                page,
              }),
            );

            if (current % 20 === 0) await sleep(0);
          }

          signal.throwIfAborted();
          await target.append(pageIndexes);
        };

        setProgress(t("split.preparing_public"));

        for (const range of context.plan.publicRanges) {
          await copyRange(
            range,
            context.publicCopy,
            t("split.building_public"),
          );
        }

        setProgress(t("split.preparing_private"));

        for (const range of context.plan.privateRanges) {
          await copyRange(
            range,
            context.privateCopy,
            t("split.building_private"),
          );
        }

        setProgress(t("split.saving_pdf"));

        context.publicCopy.finish();
        context.privateCopy.finish();

        signal.throwIfAborted();
        const publicPdf = await context.publicPdf.save();
        const privatePdf = await context.privatePdf.save();
        const originalPdf = await context.original.save();

        signal.throwIfAborted();
        setProgress(t("split.creating_zip"));

        const zip = zipSync({
          "public.pdf": publicPdf,
          "private.pdf": privatePdf,
          "original.pdf": originalPdf,
          "payload.json": strToU8(JSON.stringify(context.plan.payload)),
        });

        setProgress(t("split.saving_archive"));

        await sleep(0);
        signal.throwIfAborted();
        setSaving(true);
        return useIPC("file").file.save("splitted.zip", zip);
      },
    });

    return tasks;
  }, [inputs, config?.language]);

  const main = inputs.doc;
  const ready = Number(Boolean(main.type === "pdf" ? main.file : main.document)) +
    documents.filter(({ key }) => inputs[key]).length;
  const total = documents.length + 1;
  const folder = config?.export?.saveFolder;

  return (
    <Page className="split-workflow" tone="ink"
      title={t("split.title")} description={t("split.subtitle")}>
      <fieldset disabled={started} className="min-w-0 space-y-6">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">{t("split.main_document.title")}</h2>
            <div className="workspace-segments" role="group" aria-label={t("split.main_document.title")}>
              {(["pdf", "hightex"] as const).map((type) => (
                <button key={type} id={"main-" + type} type="button"
                  aria-pressed={main.type === type}
                  onClick={() => {
                    if (main.type !== type) change({ doc: { ...main, type } });
                  }}>
                  {t(type === "pdf" ? "split.main_document.pdf" : "split.main_document.hightex")}
                </button>
              ))}
            </div>
          </div>
          {main.type === "pdf" ? (
            <PdfField label={t("split.main_document.title")} file={main.file}
              onSelect={(file) => change({ doc: { ...main, file } })} />
          ) : docs === null ? (
            <PageNotice tone="warning" action={
              <Button variant="outline" size="sm" onClick={() => setReload((count) => count + 1)}>
                {t("dashboard.retry")}
              </Button>
            }>
              {t("category_page.documents_failed")}
            </PageNotice>
          ) : docs?.length ? (
            <Select disabled={started} value={main.document?.id ?? ""}
              onValueChange={(id) => {
                const document = docs.find((doc) => doc.id === id);
                if (document) change({ doc: { ...main, document } });
              }}>
              <SelectTrigger id="split-document" className="w-full" aria-label={t("split.main_document.select")}>
                <SelectValue placeholder={t("split.main_document.select")} />
              </SelectTrigger>
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {docs.map((doc) => (
                  <SelectItem key={doc.id} value={doc.id} className="whitespace-normal wrap-anywhere"
                    textValue={doc.title || t("common.untitled_document")}>
                    <ParsedItalic text={doc.title || t("common.untitled_document")} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <PageNotice tone="muted">{t(docs ? "split.empty" : "common.loading")}</PageNotice>
          )}
        </section>

        <section>
          <h2 className="font-semibold">{t("split.supporting")}</h2>
          <p className="mt-1 mb-2 text-sm text-muted-foreground">{t("split.first_page")}</p>
          <div className="divide-y">
            {documents.map(({ key, title, description }) => (
              <div key={key} className="split-row grid items-center gap-2 py-3">
                <div>
                  <h3 className="text-sm font-medium">{t(title)}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t(description)}</p>
                </div>
                <PdfField label={t(title)} file={inputs[key]}
                  onSelect={(file) => change({ [key]: file })} />
              </div>
            ))}
          </div>
        </section>
      </fieldset>

      <Disclosure label={t("split.contents")} className="border-t pt-3"
        contentClassName="mt-2 space-y-1 text-sm leading-relaxed text-muted-foreground">
        <p>{t("split.archive_files")}</p>
        <p>{t("split.public_policy")}</p>
      </Disclosure>

      {error && <PageNotice tone="destructive" className="wrap-anywhere">{error}</PageNotice>}
      {savedPath && (
        <PageNotice data-split-result tone="success" className="wrap-anywhere" action={
          <Button size="sm" variant="outline" onClick={async () => {
            try {
              await useIPC("file").file.showInFolder(savedPath);
            } catch (err) {
              setError(ApplicationError.normilize(err));
            }
          }}>
            <FolderOpen />{t("editor.save.reveal")}
          </Button>
        }>
          {t("split.success_description", { path: savedPath })}
        </PageNotice>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ProgressJob
          jobs={jobs}
          started={started}
          onSuccess={(path) => {
            setStarted(false);
            setSaving(false);
            setSavedPath(path);
          }}
          onError={(index, err) => {
            setStarted(false);
            setSaving(false);
            setError(jobs[index].name + " — " + ApplicationError.normilize(err));
            if (err instanceof ShouldReport) throw err;
            if (err instanceof ShouldSilent) throw new ShouldNotified(err.message);
          }}
        />
        {started ? (
          <Button data-split-cancel variant="outline" disabled={saving} onClick={() => setStarted(false)}>
            {t("common.cancel")}
          </Button>
        ) : (
          <>
            <div className="min-w-0 flex-auto space-y-1">
              <p role="status" className="text-sm font-medium">{t("split.count", { ready, total })}</p>
              <p className="text-xs text-muted-foreground wrap-anywhere">{t("split.overwrite")}</p>
              {folder && <p className="text-xs text-muted-foreground wrap-anywhere">{folder}</p>}
            </div>
            <Button className="workspace-primary" data-split-start disabled={ready !== total}
              onClick={() => {
                setError(undefined);
                setSavedPath(undefined);
                setStarted(true);
              }}>
              <FileArchive />{t("split.start")}
            </Button>
          </>
        )}
      </div>
    </Page>
  );
};
