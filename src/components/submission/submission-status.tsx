import { CircleCheck, Clock3, FilePenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { t } from "@/utils/lang";

const statuses = {
  waiting_for_review: { icon: Clock3, tone: "warning" },
  on_review: { icon: FilePenLine, tone: "info" },
  reviewed: { icon: CircleCheck, tone: "success" },
};

export function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  const { icon: Icon, tone } = statuses[status];
  return (
    <Badge data-ui-tone={tone} variant="secondary" className="gap-1.5 rounded-md">
      <Icon aria-hidden="true" />
      {t(`submission_review.status.${status}`)}
    </Badge>
  );
}
