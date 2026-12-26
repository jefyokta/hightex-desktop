import { Link } from "react-router-dom";
import { ArrowRight, FileText } from "lucide-react";
import { ParsedItalic } from "@/utils/parse-italic";
import { getCurrentLanguage, t } from "@/utils/lang";
import { SubmissionStatusBadge } from "./submission-status";
import { EmptyState } from "@/components/dashboard/empty-state";

export const SubmissionHistoryList = ({
  items,
  readyRevisionSubmissionIds = [],
  audience,
  renderAction,
}: {
  renderAction?: (item: SubmissionSummary) => React.ReactNode;
  items: SubmissionSummary[];
  readyRevisionSubmissionIds?: string[];
  audience: SubmissionList["audience"];
}) => {
  if (!items.length)
    return (
      <EmptyState
        compact
        icon={<FileText className="size-5" />}
        title={t("submission_review.empty")}
      />
    );

  const dates = new Intl.DateTimeFormat(getCurrentLanguage(), { dateStyle: "medium" });
  const ready = new Set(readyRevisionSubmissionIds);
  return (
    <ul className="workspace-list-box submission-rows min-w-0 space-y-1">
      {items.map(item => {
        const revisions = ready.has(item.id);
        const date = item.createdAt && !Number.isNaN(Date.parse(item.createdAt))
          ? dates.format(new Date(item.createdAt))
          : undefined;
        const action = revisions
          ? "mentoring.review_revisions"
          : item.snapshotPurgedAt
            ? "submission_student.review_result"
            : "submission_review.open_snapshot";
        return (
          <li key={`${item.documentId}:${item.id}`}>
            <Link
              className="workspace-list-row group flex items-center gap-3 rounded-lg p-4 [overflow-wrap:anywhere]"
              to={`/dashboard/submissions/${encodeURIComponent(item.documentId)}/${encodeURIComponent(item.id)}${revisions ? "?panel=revisions" : ""}`}
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <SubmissionStatusBadge status={item.status} />
                  <span className="tabular-nums">#{item.id}</span>
                  {date && <time dateTime={item.createdAt ?? undefined}>{date}</time>}
                </div>
                <h3 className="text-sm font-semibold leading-snug">
                  <ParsedItalic text={item.title || t("common.untitled_document")} />
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {audience !== "student" && (
                    <span className="mr-2 font-medium text-foreground">
                      {item.studentName || t("submission_review.not_recorded")}
                    </span>
                  )}
                  {t("submission_student.recipient")}:{" "}
                  {item.recipientName ?? t("submission_student.recipient_unknown")}
                  {item.recipientRoles && Object.keys(item.recipientRoles).length > 0 &&
                    ` (${Object.values(item.recipientRoles).join(", ")})`}
                </p>
                {item.snapshotPurgedAt && (
                  <p className="text-xs text-muted-foreground">{t("submission_review.archive_purged")}</p>
                )}
              </div>
              <span className={`submission-action ${revisions ? "workspace-primary" : ""}`}>
                {t(action)}
                <ArrowRight aria-hidden className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </span>
            </Link>
            {renderAction?.(item)}
          </li>
        );
      })}
    </ul>
  );
};
