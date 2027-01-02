import type { SubmissionClient } from "./submission-client";
import { parseSingleSubmission, parseSubmissionComments } from "./submission-response";

export interface AdvisorStoreData {
  documents: Record<
    string,
    { studentId: string; documentId: string; title: string }
  >;
  pending: Record<string, AdvisorPendingAction>;
  completed: string[];
}

interface AdvisorResponse {
  ok: boolean;
  status: number;
  data: unknown;
}

interface AdvisorTransport {
  request(endpoint: string, options?: RequestInit): Promise<AdvisorResponse>;
  read(): AdvisorStoreData;
  write(data: AdvisorStoreData): void;
}

class ReviewError extends Error {
  constructor(
    readonly code: SubmissionErrorCode,
    readonly status?: number,
  ) {
    super(code);
  }
}
const fail = (code: SubmissionErrorCode, status?: number): never => {
  throw new ReviewError(code, status);
};
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail("invalid_response");
  return value as Record<string, unknown>;
};
const id = (value: unknown): string => {
  if (
    (typeof value !== "string" &&
      !(typeof value === "number" && Number.isSafeInteger(value))) ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(String(value))
  )
    return fail("invalid_response");
  return String(value);
};
const flag = (value: unknown) => value === true || value === 1 || value === "1";
const unwrap = <T>(result: SubmissionResult<T>): T =>
  result.ok ? result.data : fail(result.error.code, result.error.status);

function activeStudents(value: unknown, accountId: string) {
  const data = object(value).data;
  if (!Array.isArray(data)) return fail("invalid_response");
  const seen = new Set<string>();
  const students = data
    .filter((value) => flag(object(value).is_active))
    .map((value): AdvisorStudent => {
      const mentorship = object(value);
      const student = object(mentorship.student);
      const studentId = id(student.id);
      if (
        id(mentorship.advisor_id) !== accountId ||
        id(mentorship.student_id) !== studentId ||
        seen.has(studentId) ||
        typeof student.name !== "string"
      )
        return fail("invalid_response");
      seen.add(studentId);
      return {
        id: studentId,
        name: student.name,
        nim:
          typeof student.identity_number === "string"
            ? student.identity_number
            : null,
        advisorRole: flag(mentorship.is_first_advisor)
          ? "primary"
          : "secondary",
        documents: [],
      };
    });
  return { students, seen };
}

function confirmedAction(
  pending: AdvisorPendingAction,
  submission: SubmissionSummary,
  comments: SubmissionComment[],
  accountId: string,
): boolean {
  if (pending.mismatch) return false;
  if (pending.action === "start") return submission.status !== "waiting_for_review";
  if (pending.action === "complete") return submission.status === "reviewed";

  return comments.some(
    (comment) =>
      !pending.baselineCommentIds.includes(comment.id) &&
      comment.text === pending.comment &&
      comment.authorId === accountId &&
      (!pending.commentId || comment.id === pending.commentId),
  );
}

function validateAction(input: AdvisorActionInput) {
  id(input?.requestId);
  id(input?.documentId);
  id(input?.submissionId);
  if (!["start", "comment", "complete"].includes(input.action))
    return fail("invalid_response");
  if (
    input.action === "comment" &&
    (typeof input.comment !== "string" ||
      !input.comment.trim() ||
      [...input.comment].length > 200)
  )
    return fail("invalid_comment");
}

function actionRequest(input: AdvisorActionInput): RequestInit {
  const body = input.action === "comment"
    ? { comment: input.comment }
    : {
        submission_id: input.submissionId,
        ...(input.action === "complete" && input.guidanceCard
          ? { guidance_card: input.guidanceCard }
          : {}),
      };
  return {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export class AdvisorClient {
  private writing = false;
  constructor(
    private submissions: Pick<
      SubmissionClient,
      "context" | "list" | "history" | "detail"
    >,
    private transport: AdvisorTransport,
  ) {}

  private context(sessionId?: string) {
    const context = unwrap(this.submissions.context());
    if (sessionId !== undefined && sessionId !== context.sessionId)
      return fail("session_changed");
    return context;
  }

  private key(session: ReviewSession, documentId: string, submissionId = "") {
    return JSON.stringify([
      session.serverUrl,
      session.accountId,
      documentId,
      submissionId,
    ]);
  }

  private async result<T>(
    action: () => Promise<T>,
  ): Promise<SubmissionResult<T>> {
    let session: ReviewSession | undefined;
    try {
      session = this.context();
      return { ok: true, data: await action() };
    } catch (error) {
      if (session) {
        const current = this.submissions.context();
        if (!current.ok || current.data.sessionId !== session.sessionId)
          return { ok: false, error: { code: "session_changed" } };
      }
      return {
        ok: false,
        error:
          error instanceof ReviewError
            ? { code: error.code, status: error.status }
            : { code: "request_failed" },
      };
    }
  }

  private async directoryData(
    session: ReviewSession,
  ): Promise<AdvisorDirectory> {
    const [queue, response] = await Promise.all([
      this.submissions.list(true),
      this.transport.request("/advisor/students"),
    ]);
    this.context(session.sessionId);
    const listed = unwrap(queue);
    if (!response.ok)
      return fail(
        response.status === 401
          ? "not_authenticated"
          : response.status === 403
            ? "forbidden"
            : "request_failed",
        response.status,
      );
    if (listed.audience !== "advisor") return fail("forbidden");
    const { students, seen } = activeStudents(response.data, session.accountId);
    this.syncDocuments(session, students, seen, listed.items);
    const authorizedQueue = listed.items.filter(
      (item) =>
        item.recipientId === session.accountId &&
        item.ownerId &&
        seen.has(item.ownerId),
    );
    const directory: AdvisorDirectory = { session, students, queue: authorizedQueue };
    if (listed.readyRevisionSubmissionIds !== undefined) {
      const authorizedIds = new Set(authorizedQueue.map((item) => item.id));
      directory.readyRevisionSubmissionIds = listed.readyRevisionSubmissionIds
        .filter((id) => authorizedIds.has(id));
    }
    return directory;
  }

  private syncDocuments(
    session: ReviewSession,
    students: AdvisorStudent[],
    seen: Set<string>,
    items: SubmissionSummary[],
  ) {
    const store = this.transport.read();
    const documents = { ...store.documents };
    const scope = JSON.stringify([session.serverUrl, session.accountId]);
    const prefix = scope.slice(0, -1) + ",";
    // A revoked mentorship only invalidates documents cached for this advisor and server.
    for (const [key, value] of Object.entries(documents)) {
      if (key.startsWith(prefix) && !seen.has(value.studentId))
        delete documents[key];
    }
    for (const item of items) {
      if (item.ownerId && seen.has(item.ownerId))
        documents[this.key(session, item.documentId)] = {
          studentId: item.ownerId,
          documentId: item.documentId,
          title: item.title,
        };
    }
    this.context(session.sessionId);
    this.transport.write({ ...store, documents });
    const byId = new Map(students.map((student) => [student.id, student]));
    for (const [key, value] of Object.entries(documents)) {
      if (!key.startsWith(prefix)) continue;
      byId.get(value.studentId)?.documents.push({
        id: value.documentId,
        title: value.title,
      });
    }
  }

  directory() {
    return this.result(() => this.directoryData(this.context()));
  }

  private rememberHistory(session: ReviewSession, history: SubmissionHistory) {
    const store = this.transport.read();
    this.context(session.sessionId);
    this.transport.write({
      ...store,
      documents: {
        ...store.documents,
        [this.key(session, history.documentId)]: {
          studentId: history.ownerId,
          documentId: history.documentId,
          title: history.title ?? history.items[0]?.title ?? "",
        },
      },
    });
  }

  history(input: { sessionId: string; studentId: string; documentId: string }) {
    return this.result(async () => {
      const session = this.context(input.sessionId);
      id(input.documentId);
      id(input.studentId);
      const directory = await this.directoryData(session);
      if (!directory.students.some((student) => student.id === input.studentId))
        return fail("forbidden");
      const history = unwrap(await this.submissions.history(input));
      this.context(session.sessionId);
      if (history.ownerId !== input.studentId) return fail("forbidden");
      this.rememberHistory(session, history);
      return history;
    });
  }

  private completeReceipt(
    session: ReviewSession,
    pending: AdvisorPendingAction,
  ) {
    const store = this.transport.read();
    const remaining = { ...store.pending };
    delete remaining[
      this.key(session, pending.documentId, pending.submissionId)
    ];
    const completedKey = this.key(session, pending.requestId);
    this.context(session.sessionId);
    this.transport.write({
      ...store,
      pending: remaining,
      completed: [
        ...store.completed.filter((key) => key !== completedKey),
        completedKey,
      ].slice(-200),
    });
  }

  private async stateData(
    input: AdvisorReviewInput,
  ): Promise<AdvisorReviewState> {
    const session = this.context(input.sessionId);
    id(input.documentId);
    id(input.submissionId);
    const history = unwrap(await this.submissions.history(input));
    this.context(session.sessionId);
    const submission = history.items.find(
      (item) => item.id === input.submissionId,
    );
    if (!submission) return fail("not_found");
    let canReview = false;
    if (history.ownerId !== session.accountId) {
      const directory = await this.directoryData(session);
      canReview =
        submission.recipientId === session.accountId &&
        directory.students.some((student) => student.id === history.ownerId);
      if (!canReview) return fail("forbidden");
    }
    const active = history.items.filter(
      (item) =>
        item.recipientId === session.accountId && item.status !== "reviewed",
    );
    let comments = submission.comments ?? [];
    if (submission.status === "reviewed")
      comments = unwrap(await this.submissions.detail(input)).comments;
    this.context(session.sessionId);
    if (canReview) this.rememberHistory(session, history);
    let pending: AdvisorPendingAction | null =
      this.transport.read().pending[
        this.key(session, input.documentId, input.submissionId)
      ] ?? null;
    if (pending && confirmedAction(pending, submission, comments, session.accountId)) {
      this.completeReceipt(session, pending);
      pending = null;
    }
    return {
      session,
      submission,
      comments,
      canReview,
      active: active.length === 1 && active[0].id === submission.id,
      pending,
    };
  }

  state(input: AdvisorReviewInput) {
    return this.result(() => this.stateData(input));
  }

  private beginAction(
    session: ReviewSession,
    input: AdvisorActionInput,
    comments: SubmissionComment[],
  ) {
    const pending: AdvisorPendingAction = {
      requestId: input.requestId,
      documentId: input.documentId,
      submissionId: input.submissionId,
      action: input.action,
      comment: input.action === "comment" ? input.comment : undefined,
      baselineCommentIds: comments.map((comment) => comment.id),
    };
    const key = this.key(session, input.documentId, input.submissionId);
    const store = this.transport.read();
    this.context(session.sessionId);
    this.transport.write({
      ...store,
      pending: { ...store.pending, [key]: pending },
    });
    return { key, pending };
  }

  private rejectAction(key: string, status: number): never {
    const current = this.transport.read();
    const remaining = { ...current.pending };
    delete remaining[key];
    this.transport.write({ ...current, pending: remaining });
    return fail(
      status === 422
        ? "invalid_comment"
        : status === 401 || status === 403
          ? "forbidden"
          : "state_changed",
      status,
    );
  }

  private savePending(key: string, pending: AdvisorPendingAction) {
    const current = this.transport.read();
    this.transport.write({
      ...current,
      pending: { ...current.pending, [key]: pending },
    });
  }

  private acceptReceipt(
    response: AdvisorResponse,
    input: AdvisorActionInput,
    state: AdvisorReviewState,
    receipt: { key: string; pending: AdvisorPendingAction },
  ) {
    const { key, pending } = receipt;
    const { submission, session } = state;
    try {
      const result = object(object(response.data).data);
      if (input.action === "comment") {
        const comment = parseSubmissionComments(
          [result],
          input.submissionId,
        )[0];
        if (
          comment.text !== input.comment ||
          comment.authorId !== session.accountId ||
          response.status !== 201
        )
          return fail("invalid_response");
        this.savePending(key, { ...pending, commentId: comment.id });
      } else {
        const parsed = parseSingleSubmission(
          {
            id: input.documentId,
            title: submission.title,
            author: submission.ownerId,
          },
          result,
        );
        if (
          parsed.id !== input.submissionId ||
          parsed.status !==
            (input.action === "start" ? "on_review" : "reviewed") ||
          response.status !== 200
        )
          return fail("state_changed");
      }
    } catch {
      this.savePending(key, { ...pending, mismatch: true });
      return fail("state_changed");
    }
  }

  action(
    input: AdvisorActionInput,
  ): Promise<SubmissionResult<AdvisorReviewState>> {
    return this.result(async () => {
      const session = this.context(input?.sessionId);
      validateAction(input);
      if (this.writing) return fail("busy");
      this.writing = true;
      try {
        const state = await this.stateData(input);
        if (
          this.transport
            .read()
            .completed.includes(this.key(session, input.requestId))
        )
          return state;
        if (state.pending) return fail("outcome_unknown");
        if (!state.canReview) return fail("forbidden");
        if (
          !state.active ||
          state.submission.status !==
            (input.action === "start" ? "waiting_for_review" : "on_review")
        )
          return fail("state_changed");

        const receipt = this.beginAction(session, input, state.comments);
        const endpoint =
          input.action === "comment"
            ? `/submission/${encodeURIComponent(input.submissionId)}/comment`
            : `/submission/${encodeURIComponent(input.documentId)}/${input.action === "start" ? "on-review" : "review"}`;
        let response: AdvisorResponse;
        try {
          response = await this.transport.request(endpoint, actionRequest(input));
        } catch {
          this.context(session.sessionId);
          return await this.stateData(input);
        }
        this.context(session.sessionId);
        if (!response.ok) {
          if (response.status >= 400 && response.status < 500) {
            return this.rejectAction(receipt.key, response.status);
          }
          return this.stateData(input);
        }
        this.acceptReceipt(response, input, state, receipt);
        return this.stateData(input);
      } finally {
        this.writing = false;
      }
    });
  }
}
