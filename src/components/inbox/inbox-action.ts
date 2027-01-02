const actions = {
  "submission.created": "submission",
  "submission.assigned": "submission",
  "submission.on_review": "review",
  "submission.reviewed": "review",
  "submission.comment": "review",
  "revision.created": "revisions",
  "revision.open": "revisions",
  "revision.reply": "revisions",
  "revision.ready": "revisions",
  "revision.resolved": "revisions",
  announcement: "announcement",
  academic: "academic",
} as const satisfies Record<InboxKind, string>;

export class InboxAction {
  static label(kind: InboxKind) {
    return actions[kind];
  }

  static path(item: InboxItem) {
    const action = actions[item.kind];
    if (action === "announcement" || action === "academic") return null;
    if (!item.target) throw new Error("Missing notification target");
    const { documentId, submissionId } = item.target;
    const base = `/dashboard/submissions/${encodeURIComponent(documentId)}/${encodeURIComponent(submissionId)}`;
    return action === "submission" ? base : `${base}?panel=${action}`;
  }
}
