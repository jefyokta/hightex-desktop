export interface DocumentRemoteVersions {
  session: CloudSession;
  checkedAt: number;
  cloud: "unlinked" | "missing" | "known" | "changed";
  binding: CloudBinding | null;
  commit?: CommitListResponse["commits"][number];
  submissions?: SubmissionSummary[];
}

interface Sources {
  cloud: Pick<CloudAPI, "context" | "binding" | "list">;
  submission: {
    context(): Promise<SubmissionResult<ReviewSession>>;
    history(input: {
      sessionId: string;
      documentId: string;
    }): Promise<SubmissionResult<SubmissionHistory>>;
  };
}

/** Remote receipts describe checked server versions, not unsent editor content. */
export async function readDocumentVersions(
  documentId: string,
  sources: Sources,
): Promise<DocumentRemoteVersions> {
  const session = await sources.cloud.context();
  const current = async () => {
    if ((await sources.cloud.context()).sessionId !== session.sessionId)
      throw Error("cloud_error:session_changed");
  };
  const [binding, list] = await Promise.all([
    sources.cloud.binding(session.sessionId, documentId),
    sources.cloud.list(session.sessionId),
  ]);
  await current();
  if (!binding)
    return { session, checkedAt: Date.now(), cloud: "unlinked", binding: null };
  if (
    binding.localDocumentId !== documentId ||
    binding.serverUrl !== session.serverUrl ||
    binding.accountId !== session.accountId
  )
    throw Error("cloud_error:session_changed");
  const commit = list.commits.find(
    (item) =>
      item.type === "current" && item.document_id === binding.serverDocumentId,
  );
  const review = await sources.submission.context();
  if (
    review.ok &&
    (review.data.accountId !== session.accountId ||
      review.data.serverUrl !== session.serverUrl)
  )
    throw Error("cloud_error:session_changed");
  const history = review.ok
    ? await sources.submission.history({
        sessionId: review.data.sessionId,
        documentId: binding.serverDocumentId,
      })
    : undefined;
  await current();
  let submissions: SubmissionSummary[] | undefined;
  if (review.ok) {
    const latestReview = await sources.submission.context();
    if (
      !latestReview.ok ||
      latestReview.data.sessionId !== review.data.sessionId
    )
      throw Error("cloud_error:session_changed");
  }
  if (history?.ok && review.ok) {
    if (
      history.data.session.sessionId !== review.data.sessionId ||
      history.data.documentId !== binding.serverDocumentId ||
      history.data.ownerId !== session.accountId
    )
      throw Error("cloud_error:session_changed");
    // The server supplies newest first; keep the newest receipt per selected recipient.
    const recipients = new Set<string | null>();
    submissions = history.data.items.filter((item) => {
      if (
        item.documentId !== binding.serverDocumentId ||
        recipients.has(item.recipientId)
      )
        return false;
      recipients.add(item.recipientId);
      return true;
    });
  }
  return {
    session,
    checkedAt: Date.now(),
    binding,
    commit,
    submissions,
    cloud: !commit?.sha256
      ? "missing"
      : commit.sha256 === binding.baseSha256
        ? "known"
        : "changed",
  };
}
