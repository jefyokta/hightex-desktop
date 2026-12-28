import { useState } from "react";
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Link2,
  LoaderCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CloudCommit } from "@/cloud/documents";
import type { CloudDownloadTarget } from "@/cloud/document-download";
import { ParsedItalic } from "@/utils/parse-italic";
import { t } from "@/utils/lang";
import { timeAgo } from "./version-time";

interface Props {
  current?: CloudCommit;
  linkedDocument?: Pick<HighTexDocument, "id" | "title">;
  selectedBinding?: CloudBinding | null;
  online: boolean;
  loaded: boolean;
  busy: boolean;
  showSkeleton: boolean;
  pullingSha: string | null;
  onDownload(target: CloudDownloadTarget): void;
}

export function CloudVersionCard({
  current,
  linkedDocument,
  selectedBinding,
  online,
  loaded,
  busy,
  showSkeleton,
  pullingSha,
  onDownload,
}: Props) {
  const [showTech, setShowTech] = useState(false);

  return (
    <section data-tour="cloud-version-card" className="cloud-current min-w-0 rounded-xl border border-border p-4 sm:p-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 shrink-0 text-(--workspace-brand-text)" aria-hidden="true">
            <Cloud className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">{t("remote.cloud_version")}</h2>
            {showSkeleton ? (
              <div
                className="mt-2 h-4 w-44 max-w-full motion-safe:animate-pulse rounded-full bg-foreground/10"
                aria-hidden
              />
            ) : current?.sha256 ? (
              <div className="mt-1 space-y-2">
                <p className="text-sm text-muted-foreground">
                  {current.created_at
                    ? t("remote.saved_at", {
                        time: timeAgo(current.created_at),
                      })
                    : t("remote.stored_in_cloud")}
                </p>
                <p className="wrap-break-word text-sm font-medium">
                  {current.message || (
                    <span className="text-muted-foreground">
                      {t("remote.no_note")}
                    </span>
                  )}
                </p>
                {linkedDocument && (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Link2 className="size-3.5 shrink-0" />
                    <span className="min-w-0">
                      {t("remote.linked_to")}{" "}
                      <ParsedItalic
                        text={linkedDocument.title || t("remote.untitled")}
                      />
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {online && loaded
                  ? t("remote.no_cloud_version")
                  : t("remote.cloud_status_unavailable")}
              </p>
            )}
          </div>
        </div>

        {current?.sha256 && loaded && (
          <div className="grid w-full min-w-0 gap-1">
            <Button
              variant="secondary"
              className="h-auto min-h-9 py-1.5 whitespace-normal"
              size="sm"
              onClick={() => onDownload({ kind: "latest" })}
              disabled={!online || busy}
            >
              {pullingSha === "latest" ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <ArrowDownToLine className="size-4" />
              )}
              {linkedDocument
                ? t("remote.update_local_copy")
                : t("remote.download_document")}
            </Button>
            <Button
              variant="ghost"
              className="h-auto min-h-8 whitespace-normal"
              size="sm"
              onClick={() => onDownload({ kind: "copy" })}
              disabled={!online || busy}
            >
              {t("remote.download_copy")}
            </Button>
          </div>
        )}
      </div>

      {current?.sha256 && (
        <div className="mt-3 border-t pt-3">
          <button
            type="button"
            onClick={() => setShowTech((value) => !value)}
            aria-expanded={showTech}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:underline"
          >
            {t("remote.technical_details")}
            <ChevronDown
              className={`size-3.5 transition-transform ${
                showTech ? "rotate-180" : ""
              }`}
            />
          </button>
          {showTech && (
            <dl className="mt-3 space-y-3">
              <TechRow
                label={t("remote.server_id")}
                value={current.document_id}
              />
              <TechRow
                label={t("remote.local_id")}
                value={linkedDocument?.id}
              />
              <TechRow label={t("remote.sha256")} value={current.sha256} />
              <TechRow
                label={t("remote.selected_draft_base_sha256")}
                value={selectedBinding?.baseSha256}
              />
            </dl>
          )}
        </div>
      )}
    </section>
  );
}

function TechRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 flex items-start gap-1">
        <span className="min-w-0 flex-1 break-all font-mono text-xs">
          {value || t("remote.not_linked_status")}
        </span>
        {value && <CopyButton value={value} label={label} />}
      </dd>
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error(t("citation.copy_failed"));
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={t("remote.copy_detail", { label })}
      className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:text-current"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}
