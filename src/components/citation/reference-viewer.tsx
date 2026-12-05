import { useMemo, useState, type ReactElement } from "react";
import type { CiteUtils } from "bibtex.js";
import {
  BookOpen,
  Check,
  Copy,
  FileText,
  Globe,
  Link2,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import { formatCitationBibliography } from "@/utils/citation";
import { referenceBibtex, referenceDetails } from "@/utils/reference-details";
import { t, type LocaleKey } from "@/utils/lang";
import { CitationUsage, type ReferenceUsageView } from "./citation-usage";
import { ReferenceSourceLink } from "./reference-source-link";
import { ReferenceType } from "./reference-type";
import { ReferenceEditForm } from "./reference-edit-form";
import type { SaveReference } from "@/utils/reference-edit";

export function ReferenceViewer({
  citation,
  usage,
  children,
  onSave,
}: {
  citation: CiteUtils;
  usage?: ReferenceUsageView;
  children?: ReactElement;
  onSave?: SaveReference;
}) {
  useAppLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        {children ?? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs text-muted-foreground"
          >
            <BookOpen className="size-3.5" />
            {t("citation.viewer.view")}
          </Button>
        )}
      </DialogTrigger>
      {open && (
        <ReferenceViewerContent
          citation={citation}
          usage={usage}
          onSave={onSave}
          onBusyChange={setBusy}
        />
      )}
    </Dialog>
  );
}

function ReferenceViewerContent({
  citation,
  usage,
  onSave,
  onBusyChange,
}: {
  citation: CiteUtils;
  usage?: ReferenceUsageView;
  onSave?: SaveReference;
  onBusyChange(busy: boolean): void;
}) {
  const [editing, setEditing] = useState(false);
  const viewport = useDialogViewport();
  const details = useMemo(() => referenceDetails(citation), [citation]);
  const bibliography = useMemo(
    () => formatCitationBibliography(citation),
    [citation],
  );
  const bibtex = useMemo(() => referenceBibtex(citation), [citation]);
  const metadata: [LocaleKey, string][] = [
    ["citation.viewer.authors", details.authors],
    ["citation.viewer.editors", details.editors],
    ["citation.viewer.publication", details.publication],
    [
      "citation.viewer.publisher",
      [details.publisher, details.publisherPlace].filter(Boolean).join(" · "),
    ],
    ["citation.viewer.year", details.year],
    ["citation.viewer.volume", details.volume],
    ["citation.viewer.issue", details.issue],
    ["citation.viewer.pages", details.pages],
    ["citation.viewer.edition", details.edition],
    ["citation.viewer.isbn", details.isbn],
    ["citation.viewer.issn", details.issn],
    ["citation.viewer.language", details.language],
  ];
  return (
    <DialogContent
      data-reference-viewer
      style={viewport}
      className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl"
    >
      <header className="shrink-0 border-b bg-muted/25 px-6 pt-7 pb-6 sm:px-8">
        <div className="mb-4 flex flex-wrap items-center gap-2 pr-8 text-[11px] font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5 uppercase tracking-widest">
            <BookOpen className="size-3.5" />
            {t("citation.viewer.title")}
          </span>
          {details.year && (
            <span className="rounded-full border bg-background px-2 py-0.5">
              {details.year}
            </span>
          )}
          {details.type && (
            <span className="rounded-full border bg-background px-2 py-0.5">
              <ReferenceType type={details.type} />
            </span>
          )}
        </div>
        <DialogTitle className="pr-4 text-xl leading-snug font-semibold tracking-tight sm:text-2xl [overflow-wrap:anywhere]">
          {details.title || t("editor.expandable.citation.untitled")}
        </DialogTitle>
        <DialogDescription className="mt-3 leading-relaxed [overflow-wrap:anywhere]">
          {details.authors ||
            details.editors ||
            t("citation.viewer.description")}
        </DialogDescription>
        {details.publication && (
          <p className="mt-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {details.publication}
          </p>
        )}
        {onSave && !editing && (
          <Button
            data-reference-edit-trigger
            type="button"
            variant="outline"
            size="sm"
            className="mt-4 gap-1.5"
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-3.5" />
            {t("citation.viewer.edit")}
          </Button>
        )}
      </header>
      {editing && onSave ? (
        <ReferenceEditForm
          citation={citation}
          onSave={onSave}
          onCancel={() => setEditing(false)}
          onSaved={() => setEditing(false)}
          onBusyChange={onBusyChange}
        />
      ) : (
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          <div className="grid sm:grid-cols-[minmax(0,1fr)_260px]">
            <main className="min-w-0 space-y-7 p-6 sm:p-8">
              <section>
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                  <FileText className="size-4 text-muted-foreground" />
                  {t("citation.viewer.metadata")}
                </h3>
                <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
                  {metadata
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <div
                        key={label}
                        className={
                          label === "citation.viewer.authors" ||
                          label === "citation.viewer.editors" ||
                          label === "citation.viewer.publication" ||
                          label === "citation.viewer.publisher"
                            ? "col-span-2"
                            : "min-w-0"
                        }
                      >
                        <dt className="text-[11px] text-muted-foreground">
                          {t(label)}
                        </dt>
                        <dd className="mt-1 text-sm leading-relaxed [overflow-wrap:anywhere]">
                          {value}
                        </dd>
                      </div>
                    ))}
                </dl>
                {!metadata.some(([, value]) => value) && (
                  <p className="text-xs text-muted-foreground">
                    {t("citation.viewer.no_metadata")}
                  </p>
                )}
              </section>
              <section className="border-t pt-6">
                <h3 className="mb-3 text-sm font-semibold">
                  {t("citation.viewer.citation")}
                </h3>
                <Tabs defaultValue="apa">
                  <TabsList aria-label={t("citation.viewer.citation")}>
                    <TabsTrigger value="apa">APA</TabsTrigger>
                    <TabsTrigger value="bibtex">BibTeX</TabsTrigger>
                  </TabsList>
                  <TabsContent value="apa">
                    <ReferenceCopy text={bibliography} label="APA" />
                  </TabsContent>
                  <TabsContent value="bibtex">
                    <ReferenceCopy text={bibtex} label="BibTeX" code />
                  </TabsContent>
                </Tabs>
              </section>
            </main>
            <aside className="min-w-0 space-y-6 border-t bg-muted/20 p-6 sm:border-t-0 sm:border-l">
              <section>
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
                  <Globe className="size-4 text-muted-foreground" />
                  {t("citation.viewer.sources")}
                </h3>
                <div className="space-y-3">
                  {details.rawDoi && (
                    <div className="rounded-xl border bg-background p-3.5">
                      <p className="mb-2 text-[10px] font-semibold tracking-widest text-muted-foreground">
                        DOI
                      </p>
                      {details.doi ? (
                        <ReferenceSourceLink
                          href={details.doi.url}
                          className="items-start leading-relaxed [overflow-wrap:anywhere]"
                        >
                          {details.doi.label}
                        </ReferenceSourceLink>
                      ) : (
                        <p className="text-xs [overflow-wrap:anywhere]">
                          {details.rawDoi}
                        </p>
                      )}
                    </div>
                  )}
                  {details.sourceUrl && (
                    <div className="rounded-xl border bg-background p-3.5">
                      <p className="mb-2 text-[10px] font-semibold tracking-widest text-muted-foreground">
                        URL
                      </p>
                      {details.sourceLink ? (
                        <ReferenceSourceLink
                          href={details.sourceLink}
                          className="items-start leading-relaxed [overflow-wrap:anywhere]"
                        >
                          {details.sourceUrl}
                        </ReferenceSourceLink>
                      ) : (
                        <>
                          <p className="text-xs [overflow-wrap:anywhere]">
                            {details.sourceUrl}
                          </p>
                          <p className="mt-2 text-[11px] text-muted-foreground">
                            {t("citation.viewer.https_only")}
                          </p>
                        </>
                      )}
                    </div>
                  )}
                  {!details.rawDoi && !details.sourceUrl && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t("citation.viewer.no_sources")}
                    </p>
                  )}
                  {(details.doi || details.sourceLink) && (
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      {t("citation.viewer.browser_hint")}
                    </p>
                  )}
                </div>
              </section>
              <section className="border-t pt-5">
                <h3 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Link2 className="size-3.5" />
                  {t("citation.viewer.key")}
                </h3>
                <p className="mt-2 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
                  {details.key}
                </p>
              </section>
              {usage && (
                <section className="border-t pt-5">
                  <h3 className="text-xs font-medium text-muted-foreground">
                    {t("citation.viewer.usage")}
                  </h3>
                  <CitationUsage referenceKey={details.key} usage={usage} />
                </section>
              )}
            </aside>
          </div>
        </div>
      )}
    </DialogContent>
  );
}

function ReferenceCopy({
  text,
  label,
  code = false,
}: {
  text: string;
  label: string;
  code?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 overflow-hidden rounded-xl border bg-muted/20">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          {label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs"
          onClick={() => {
            void navigator.clipboard
              .writeText(text)
              .then(() => {
                setCopied(true);
                toast.success(t("citation.copied"));
              })
              .catch(() => toast.error(t("citation.copy_failed")));
          }}
        >
          {copied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {t("citation.copy")}
        </Button>
      </div>
      <p
        className={`whitespace-pre-wrap p-4 text-xs leading-6 [overflow-wrap:anywhere] ${code ? "font-mono" : ""}`}
      >
        {text}
      </p>
    </div>
  );
}
