import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { editorReferences } from "@/workspaces/editor/references";
import { useAppLanguage } from "@/hooks/use-app-language";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import { ReferenceRepository } from "@/editor/storage/reference-repository";
import {
  externalReferenceBibliography,
  externalReferenceCitation,
  saveExternalReference,
} from "@/utils/external-reference";
import { t } from "@/utils/lang";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ReferenceEditForm } from "./reference-edit-form";
import type { ExternalReferenceRequest } from "../../../shared/external-reference";

export function ExternalReferenceDialog() {
  useAppLanguage();
  const { state } = useWorkspaces();
  const viewport = useDialogViewport();
  const [request, setRequest] = useState<ExternalReferenceRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const repository = useMemo(() => new ReferenceRepository(), []);
  const draft = useMemo(() => {
    try {
      return {
        citation: request ? externalReferenceCitation(request) : null,
        error: "",
      };
    } catch (cause) {
      return {
        citation: null,
        error: cause instanceof Error ? cause.message : String(cause),
      };
    }
  }, [request]);
  const api = editorReferences.external();

  useEffect(() => {
    if (!api) return;
    let active = true;
    let running = false;
    let again = false;
    const refresh = async () => {
      again = true;
      if (running) return;
      running = true;
      try {
        while (active && again) {
          again = false;
          const pending = await api.pending();
          if (!active) return;
          if (pending?.save) {
            const result = await saveExternalReference(pending, repository);
            await api.complete(pending.id, result);
            again = true;
          } else {
            setRequest(pending);
            setError("");
          }
        }
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        running = false;
      }
    };
    const off = api.onChange(() => void refresh());
    void refresh();
    return () => {
      active = false;
      off();
    };
  }, [api, revision, repository]);

  const dismiss = async () => {
    if (!request || busy) return;
    setBusy(true);
    try {
      await api.dismiss(request.id);
      setRevision((value) => value + 1);
    } catch (cause) {
      toast.error(t("citation.external.failed"), {
        description: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      setBusy(false);
    }
  };
  const workspace = state?.profiles.find(
    (profile) => profile.id === request?.workspaceId,
  );

  return (
    <Dialog
      open={Boolean(request || error)}
      onOpenChange={(open) => {
        if (!open) {
          if (request) void dismiss();
          else setError("");
        }
      }}
    >
      <DialogContent
        data-external-reference
        style={viewport}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl"
      >
        <header className="shrink-0 border-b px-6 pt-7 pb-5 sm:px-8">
          <DialogTitle>{t("citation.external.title")}</DialogTitle>
          <DialogDescription className="mt-3">
            {t("citation.external.description", {
              workspace: workspace?.name ?? request?.workspaceId ?? "",
            })}
          </DialogDescription>
        </header>
        {error || draft.error ? (
          <div className="space-y-4 p-6">
            <p role="alert" className="text-sm text-destructive">
              {t("citation.external.failed")} {error || draft.error}
            </p>
            {draft.error ? (
              <Button onClick={() => void dismiss()}>
                {t("common.cancel")}
              </Button>
            ) : (
              <Button onClick={() => setRevision((value) => value + 1)}>
                {t("dashboard.retry")}
              </Button>
            )}
          </div>
        ) : (
          request &&
          draft.citation && (
            <ReferenceEditForm
              key={request.id}
              citation={draft.citation}
              intent="create"
              onBusyChange={setBusy}
              onCancel={() => void dismiss()}
              onSaved={() => setRevision((value) => value + 1)}
              onSave={async (original, values) => {
                const result = await repository.importBibtex(
                  externalReferenceBibliography(original, values,
                    "format" in request.reference ? request.reference.bibtex : undefined),
                );
                if (result.errors.length || result.records.length !== 1)
                  throw Error(
                    result.errors.join(" ") || t("citation.external.failed"),
                  );
                await api.dismiss(request.id);
              }}
            />
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
