import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import type { useCitationAuthors } from "@/hooks/use-citation-authors";
import { t } from "@/utils/lang";
import { CitationNameFields } from "./citation-name-fields";

export function CitationAuthorsDialog({
  form,
}: {
  form: ReturnType<typeof useCitationAuthors>;
}) {
  const viewport = useDialogViewport();
  return (
    <Dialog
      open={form.open}
      onOpenChange={(open) => {
        if (!open) form.close();
      }}
    >
      <DialogContent
        data-citation-authors
        style={viewport}
        className="flex flex-col overflow-hidden sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>
            {t("editor.expandable.citation.edit_authors")}
          </DialogTitle>
          <DialogDescription>
            {t("editor.expandable.citation.author_hint")}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto">
          <CitationNameFields
            names={form.authors}
            disabled={form.saving}
            onChange={form.setAuthors}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={form.saving} onClick={form.close}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={form.saving}
            aria-busy={form.saving}
            onClick={form.save}
          >
            {t("editor.expandable.citation.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
