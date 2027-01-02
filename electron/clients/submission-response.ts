export const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid response");
  return value as Record<string, unknown>;
};

export const id = (value: unknown) => {
  const result =
    typeof value === "number" && Number.isSafeInteger(value)
      ? String(value)
      : value;
  if (typeof result !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(result))
    throw new Error("Invalid ID");
  return result;
};

export const text = (value: unknown) => (typeof value === "string" ? value : null);

function guidanceCard(raw: unknown): GuidanceCardEntry {
  const value = record(raw);
  if (
    value.stage != null &&
    value.stage !== "proposal" &&
    value.stage !== "defense"
  )
    throw Error("Invalid B2 stage");
  for (const [key, max] of [["chapters", 100], ["summary", 1000]] as const) {
    const field = value[key];
    if (field != null && (typeof field !== "string" || [...field].length > max))
      throw Error("Invalid B2 content");
  }
  return {
    stage: value.stage ?? null,
    chapters: text(value.chapters),
    summary: text(value.summary),
  };
}

const roles = (value: unknown): Record<string, string> => {
  if (value == null) return {};
  const result = record(value);
  if (Object.values(result).some((label) => typeof label !== "string"))
    throw new Error("Invalid recipient roles");
  return result as Record<string, string>;
};

export const parseSubmissionComments = (
  value: unknown,
  submissionId: string,
): SubmissionComment[] => {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error("Invalid comments");
  return value.map((value) => {
    const comment = record(value);
    if (
      id(comment.submission_id) !== submissionId ||
      typeof comment.comment !== "string"
    )
      throw new Error("Invalid comment");
    return {
      id: id(comment.id),
      text: comment.comment,
      author: comment.commentator
        ? text(record(comment.commentator).name)
        : null,
      authorId: comment.advisor_id == null ? null : id(comment.advisor_id),
      createdAt: text(comment.created_at),
    };
  });
};

export function parseRecipients(value: unknown): SubmissionRecipient[] {
  const data = record(value).data;
  if (!Array.isArray(data)) throw new Error("Invalid recipients");
  const items = data.map((value) => {
    const recipient = record(value);
    const recipientId = id(recipient.id);
    if (
      !/^[1-9][0-9]*$/.test(recipientId) ||
      typeof recipient.name !== "string" ||
      !recipient.name.trim()
    )
      throw new Error("Invalid recipient");
    return {
      id: recipientId,
      name: recipient.name,
      roles: roles(recipient.roles),
      ...(typeof recipient.retry_at === "string" &&
        Number.isFinite(Date.parse(recipient.retry_at))
        ? { retryAt: recipient.retry_at }
        : {}),
    };
  });
  if (new Set(items.map((item) => item.id)).size !== items.length)
    throw new Error("Duplicate recipients");
  return items;
}

export function documentSubmissions(value: unknown): SubmissionSummary[] {
  const document = record(value);
  const documentId = id(document.id);
  if (!Array.isArray(document.submission))
    throw new Error("Invalid submissions");
  const author = document.author_data ? record(document.author_data) : null;
  return document.submission.map((value): SubmissionSummary => {
    const submission = record(value);
    if (id(submission.document_id) !== documentId)
      throw new Error("Document mismatch");
    const status = submission.status;
    if (
      status !== "waiting_for_review" &&
      status !== "on_review" &&
      status !== "reviewed"
    )
      throw new Error("Unknown status");
    const submissionId = id(submission.id);
    return {
      id: submissionId,
      ...(submission.can_assign_recipient === true && { canReassign: true }),
      ...(submission.request_id != null && { requestId: id(submission.request_id) }),
      documentId,
      title: text(document.title) ?? "",
      studentName: text(author?.name),
      ownerId:
        document.author == null
          ? null
          : id(
              typeof document.author === "object"
                ? record(document.author).id
                : document.author,
            ),
      recipientId:
        submission.recipient_id == null ? null : id(submission.recipient_id),
      recipientName: text(submission.recipient_name),
      recipientRoles: roles(submission.recipient_roles),
      snapshotPurgedAt: text(submission.snapshot_purged_at),
      status,
      createdAt: text(submission.created_at),
      reviewedAt: text(submission.reviewed_at),
      ...(submission.guidance_card == null
        ? {}
        : { guidanceCard: guidanceCard(submission.guidance_card) }),
      comments: parseSubmissionComments(submission.comment, submissionId),
    };
  });
}

export function parseSingleSubmission(
  document: Record<string, unknown>,
  submission: Record<string, unknown>,
): SubmissionSummary {
  return documentSubmissions({ ...document, submission: [submission] })[0];
}

function advisorRevisionIds(ready: unknown, items: SubmissionSummary[]): string[] {
  if (!Array.isArray(ready)) throw new Error("Invalid revision work");

  const ids = [...new Set(ready.map(id))];
  const inbox = new Set(items.map((item) => item.id));
  if (ids.some((value) => !inbox.has(value)))
    throw new Error("Revision work is outside the inbox");
  return ids;
}

function studentRevisionWork(work: unknown, items: SubmissionSummary[]) {
  if (work === null) return null;
  const target = record(work);
  const documentId = id(target.document_id);
  const submissionId = id(target.submission_id);
  const assigned = items.some(
    (item) =>
      item.documentId === documentId &&
      item.id === submissionId &&
      item.recipientId,
  );
  if (!assigned) throw new Error("Student revision work is outside the history");
  return { documentId, submissionId };
}

// Api/Submission::index returns a list for advisors and { document } for students.
export const parseSubmissionList = (
  value: unknown,
): Omit<SubmissionList, "session"> => {
  const response = record(value);
  const data = response.data;
  const audience = Array.isArray(data) ? "advisor" : "student";
  const documents = Array.isArray(data)
    ? data
    : [record(data).document].filter((document) => document !== null);
  const items = documents.flatMap(documentSubmissions);
  const result: Omit<SubmissionList, "session"> = { audience, items };

  const ready = response.ready_revision_submissions;
  if (ready !== undefined) {
    if (audience !== "advisor") throw new Error("Invalid revision work");
    result.readyRevisionSubmissionIds = advisorRevisionIds(ready, items);
  }

  const work = response.student_revision_work;
  if (work !== undefined) {
    if (audience !== "student") throw new Error("Invalid student revision work");
    result.studentRevisionWork = studentRevisionWork(work, items);
  }
  return result;
};
