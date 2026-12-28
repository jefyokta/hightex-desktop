import { editorClipboard } from "@/workspaces/editor/clipboard";
import { useMemo, useRef, useState, type ReactElement } from "react";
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

interface EditorActions {
  onEdit?(citation: CiteUtils): void;
  onNavigateUsage?: React.ComponentProps<typeof CitationUsage>["onNavigate"];
}

export function ReferenceViewer({
  citation,
  editorActions,
  usage,
  children,
  onSave,
}: {
  citation: CiteUtils;
  editorActions?: EditorActions;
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
            className="workspace-link gap-1.5 text-xs text-muted-foreground"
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
          editorActions={editorActions}
          onClose={() => setOpen(false)}
          onBusyChange={setBusy}
        />
      )}
    </Dialog>
  );
}

function ReferenceViewerContent({
  citation,
  editorActions,
  usage,
  onSave,
  onClose,
  onBusyChange,
}: {
  citation: CiteUtils;
  editorActions?: EditorActions;
  usage?: ReferenceUsageView;
  onSave?: SaveReference;
  onClose(): void;
  onBusyChange(busy: boolean): void;
}) {
  const afterClose = useRef<() => void>();
  const leaveViewer = (action: () => void) => {
    afterClose.current = action;
    onClose();
  };
  const [editing, setEditing] = useState(false);
  const viewport = useDialogViewport();
  const details = useMemo(() => referenceDetails(citation), [citation]);
  const bibliography = useMemo(
    () => formatCitationBibliography(citation),
    [citation],
  );
  const bibtex = useMemo(() => referenceBibtex(citation), [citation]);
  return (
    <DialogContent
      data-reference-viewer
      onCloseAutoFocus={event => {
        if (!afterClose.current) return;
        event.preventDefault();
        afterClose.current();
      }}
      style={viewport}
      className={editorActions && !editing
        ? "flex w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl!"
        : "flex h-[min(48rem,90dvh)] w-[calc(100%-2rem)] max-h-[calc(100dvh-24px)] flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-4xl!"}
    >
      {editorActions && !editing ? (
        <header className="max-h-[28dvh] shrink-0 overflow-y-auto px-6 pt-5 pr-12">
          <DialogTitle className="text-base leading-snug [overflow-wrap:anywhere]">
            {details.title || t("editor.expandable.citation.untitled")}
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs [overflow-wrap:anywhere]">
            {citation.toCiteA() || t("citation.viewer.description")}
            {details.type && <> · <ReferenceType type={details.type} /></>}
          </DialogDescription>
        </header>
      ) : (
        <header
          className={`shrink-0 overflow-y-auto bg-muted px-5 py-5 sm:px-7 ${
            editing ? "max-h-40" : "max-h-[36dvh]"
          }`}
        >
          <div className="mb-4 flex flex-wrap items-center gap-2 pr-8 text-[11px] font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5 uppercase tracking-widest">
              <BookOpen className="size-3.5" />
              {t("citation.viewer.title")}
            </span>
            {details.year && (
              <span className="rounded-md bg-background px-2 py-0.5">
                {details.year}
              </span>
            )}
            {details.type && (
              <span className="rounded-md bg-background px-2 py-0.5">
                <ReferenceType type={details.type} />
              </span>
            )}
          </div>
          <DialogTitle className="pr-4 text-lg leading-snug font-semibold tracking-tight sm:text-xl [overflow-wrap:anywhere]">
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
              className="workspace-primary mt-4 gap-1.5"
              onClick={() => setEditing(true)}
            >
              <Pencil className="size-3.5" />
              {t("citation.viewer.edit")}
            </Button>
          )}
        </header>
      )}
      {editing && onSave ? (
        <ReferenceEditForm
          citation={citation}
          onSave={onSave}
          onCancel={() => setEditing(false)}
          onSaved={() => setEditing(false)}
          onBusyChange={onBusyChange}
        />
      ) : editorActions ? (
        <>
          <Tabs defaultValue="apa" className="writing-reference-tabs min-h-0 gap-0 px-6 py-4">
            <TabsList aria-label={t("citation.viewer.title")} className="w-full shrink-0">
              <TabsTrigger value="apa">APA</TabsTrigger>
              <TabsTrigger value="bibtex">BibTeX</TabsTrigger>
              <TabsTrigger value="details">{t("citation.viewer.details_tab")}</TabsTrigger>
              {usage && <TabsTrigger value="usage">{t("citation.viewer.usage_tab")}</TabsTrigger>}
            </TabsList>
            <div className="min-h-0 h-[min(15rem,36dvh)]">
              <TabsContent value="apa">
                <ReferenceCopy text={bibliography} label="APA" />
              </TabsContent>
              <TabsContent value="bibtex">
                <ReferenceCopy text={bibtex} label="BibTeX" code />
              </TabsContent>
              <TabsContent value="details" className="space-y-5 pt-5">
                <PublicationDetails details={details} />
                <ReferenceSources details={details} />
              </TabsContent>
              {usage && (
                <TabsContent value="usage">
                  <CitationUsage
                    referenceKey={details.key}
                    usage={usage}
                    defaultOpen
                    onNavigate={editorActions.onNavigateUsage && (location =>
                      leaveViewer(() => editorActions.onNavigateUsage?.(location)))}
                  />
                </TabsContent>
              )}
            </div>
          </Tabs>
          <footer className="flex shrink-0 flex-wrap justify-end gap-2 px-6 pb-5">
            {editorActions.onEdit && (
              <Button size="sm" variant="ghost" onClick={() => leaveViewer(() => editorActions.onEdit?.(citation))}>
                {t("editor.expandable.citation.edit_authors")}
              </Button>
            )}
            {onSave && (
              <Button data-reference-edit-trigger size="sm" variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" />
                {t("citation.viewer.edit")}
              </Button>
            )}
          </footer>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="grid sm:grid-cols-[minmax(0,1fr)_260px]">
            <main className="min-w-0 space-y-7 p-6 sm:p-8">
              <PublicationDetails details={details} />
              <section className="pt-1">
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
            <aside className="min-w-0 m-3 space-y-6 self-start rounded-xl bg-muted p-4">
              <ReferenceSources details={details} />
              {usage && (
                <section className="pt-1">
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
    <div className="mt-3 overflow-hidden rounded-xl bg-muted">
      <div className="flex items-center justify-between px-4 py-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          {label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-xs"
          onClick={() => {
            void editorClipboard.writeText(text)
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

type DetailsProps = { details: ReturnType<typeof referenceDetails> };

function PublicationDetails({ details }: DetailsProps) {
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
  );
}

function ReferenceSources({ details }: DetailsProps) {
  return (
    <>
      <section>
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <Globe className="size-4 text-muted-foreground" />
          {t("citation.viewer.sources")}
        </h3>
        <div className="space-y-3">
          {details.rawDoi && (
            <div className="rounded-lg bg-background p-3.5">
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
            <div className="rounded-lg bg-background p-3.5">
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
      <section className="pt-1">
        <h3 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Link2 className="size-3.5" />
          {t("citation.viewer.key")}
        </h3>
        <p className="mt-2 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
          {details.key}
        </p>
      </section>
    </>
  );
}
