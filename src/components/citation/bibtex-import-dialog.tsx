import { Button } from "@/components/ui/button";
import { useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/utils/lang";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowRight } from "lucide-react";
import type { useBibtexImport } from "@/hooks/use-bibtex-import";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";

type Props = {
  form: ReturnType<typeof useBibtexImport>;
};

export const BibtexImportDialog = ({ form }: Props) => {
  const viewport = useDialogViewport();
  const file = useRef<HTMLInputElement>(null);
  const {
    open,
    bibText,
    setBibText,
    doiLink,
    setDoiLink,
    close,
    handleFileChange,
    fetchFromDoi,
  } = form;
  return (
    <Dialog open={open} onOpenChange={form.onOpenChange}>
      <DialogContent
        showCloseButton
        style={viewport}
        className="flex h-[min(38rem,85dvh)] w-[calc(100%-2rem)] max-w-2xl! flex-col overflow-hidden p-5"
      >
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>{t("citation.import_title")}</DialogTitle>

          <DialogDescription>
            {t("citation.import_description")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-1">
          <div className="flex items-center gap-2">
            <Input
              aria-label={t("citation.doi_placeholder")}
              placeholder={t("citation.doi_placeholder")}
              value={doiLink}
              disabled={form.importing}
              onChange={(event) => setDoiLink(event.target.value)}
            />
            <Button
              size="icon"
              aria-label={t("citation.fetch_doi")}
              title={t("citation.fetch_doi")}
              disabled={form.importing || !doiLink.trim()}
              onClick={fetchFromDoi}
            >
              <ArrowRight />
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="reference-bibtex" className="text-sm font-medium">
              {t("citation.bibtex_content")}
            </label>
            <input
              ref={file}
              type="file"
              accept=".bib,application/x-bibtex,text/x-bibtex"
              className="hidden"
              onChange={handleFileChange}
              disabled={form.importing}
            />
            <Button size="sm" variant="secondary" disabled={form.importing} onClick={() => file.current?.click()}>
              {t("citation.upload_bib")}
            </Button>
          </div>
          <Textarea
            id="reference-bibtex"
            value={bibText}
            disabled={form.importing}
            onChange={(event) => setBibText(event.target.value)}
            placeholder={t("citation.bibtex_placeholder")}
            className="min-h-28 flex-1 resize-none p-3 font-mono text-sm"
          />
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("citation.validation_description")}
          </p>
        </div>

        <DialogFooter className="m-0 shrink-0 flex-row justify-end border-0 bg-transparent p-0">
          <Button variant="outline" onClick={close} disabled={form.importing}>
            {t("common.cancel")}
          </Button>

          <Button
            className="workspace-primary"
            onClick={form.submit}
            disabled={form.importing || !bibText.trim()}
            aria-busy={form.importing}
          >
            {t("citation.import")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
