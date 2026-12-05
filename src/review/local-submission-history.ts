import { recipientSubmissionHistory } from "./submission-comparison";

interface Sources {
  cloud: Pick<CloudAPI, "context" | "binding">;
  submission: {
    context(): Promise<SubmissionResult<ReviewSession>>;
    history(input: {
      sessionId: string;
      documentId: string;
    }): Promise<SubmissionResult<SubmissionHistory>>;
  };
}

/** Cloud bindings and review history have distinct session nonces for the same actor. */
export async function readLocalSubmissionHistory(
  documentId: string,
  sources: Sources,
) {
  const cloud = await sources.cloud.context();
  const review = await sources.submission.context();
  if (!review.ok) throw Error(`submission_error:${review.error.code}`);
  const session = review.data;
  if (
    session.accountId !== cloud.accountId ||
    session.serverUrl !== cloud.serverUrl
  )
    throw Error("submission_error:session_changed");
  const binding = await sources.cloud.binding(cloud.sessionId, documentId);
  if (!binding) throw Error("submission_error:unlinked");
  if (
    binding.localDocumentId !== documentId ||
    binding.accountId !== cloud.accountId ||
    binding.serverUrl !== cloud.serverUrl
  )
    throw Error("submission_error:session_changed");
  const history = await sources.submission.history({
    sessionId: session.sessionId,
    documentId: binding.serverDocumentId,
  });
  if (!history.ok) throw Error(`submission_error:${history.error.code}`);
  const [currentCloud, currentReview] = await Promise.all([
    sources.cloud.context(),
    sources.submission.context(),
  ]);
  if (
    currentCloud.sessionId !== cloud.sessionId ||
    !currentReview.ok ||
    currentReview.data.sessionId !== session.sessionId ||
    history.data.session.sessionId !== session.sessionId ||
    history.data.documentId !== binding.serverDocumentId ||
    history.data.ownerId !== session.accountId
  )
    throw Error("submission_error:session_changed");
  const eligible = history.data.items.filter(
    (item) =>
      item.documentId === binding.serverDocumentId &&
      item.ownerId === session.accountId,
  );
  const recipients = new Set(
    eligible
      .map((item) => item.recipientId)
      .filter((id): id is string => Boolean(id)),
  );
  const latest = Array.from(
    recipients,
    (recipientId) =>
      recipientSubmissionHistory(
        { documentId: binding.serverDocumentId, recipientId },
        eligible,
      ).slice(-1)[0]!,
  ).sort((a, b) =>
    (a.recipientName ?? a.recipientId!).localeCompare(
      b.recipientName ?? b.recipientId!,
      "en",
      { numeric: true },
    ),
  );
  return { session, binding, latest, items: eligible };
}
