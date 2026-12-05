import type {
  GuidanceAPI,
  GuidanceRevision,
} from "../../shared/guidance-contract";
import { readLocalSubmissionHistory } from "./local-submission-history";

export interface PendingSubmissionRevision {
  documentId: string;
  submissionId: string;
  revision: GuidanceRevision;
}
export type SubmissionRevisionWork =
  | { checked: true; items: PendingSubmissionRevision[] }
  | { checked: false; items: [] };

/** Older unresolved instructions still belong to their original submitted snapshot. */
export async function readSubmissionRevisionWork(
  documentId: string,
  recipientId: string,
  sources: Parameters<typeof readLocalSubmissionHistory>[1] & {
    submission: { revisions: Pick<GuidanceAPI, "list"> };
  },
  signal: AbortSignal,
): Promise<SubmissionRevisionWork> {
  const history = await readLocalSubmissionHistory(documentId, sources);
  signal.throwIfAborted();
  const items: PendingSubmissionRevision[] = [];
  for (const submission of history.items.filter(
    (item) => item.recipientId === recipientId,
  )) {
    const response = await sources.submission.revisions.list({
      sessionId: history.session.sessionId,
      documentId: submission.documentId,
      submissionId: submission.id,
    });
    signal.throwIfAborted();
    if (!response.ok) return { checked: false, items: [] };
    const data = response.data;
    if (
      data.session.sessionId !== history.session.sessionId ||
      data.documentId !== submission.documentId ||
      data.submissionId !== submission.id ||
      data.recipientId !== recipientId
    )
      throw Error("submission_error:session_changed");
    if (!data.canProgress) continue;
    for (const revision of data.items)
      if (
        revision.submissionId === submission.id &&
        revision.reviewerId === recipientId &&
        ["open", "in_progress"].includes(revision.status)
      )
        items.push({
          documentId: submission.documentId,
          submissionId: submission.id,
          revision,
        });
  }
  const current = await sources.submission.context();
  signal.throwIfAborted();
  if (!current.ok || current.data.sessionId !== history.session.sessionId)
    throw Error("submission_error:session_changed");
  return { checked: true, items };
}
