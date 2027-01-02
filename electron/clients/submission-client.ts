import { createHash, randomUUID } from "node:crypto";
import {
  documentSubmissions,
  id,
  parseRecipients,
  parseSingleSubmission,
  parseSubmissionComments,
  parseSubmissionList,
  record,
  text,
} from "./submission-response";

export { parseSubmissionComments, parseSubmissionList };

interface SessionCredentials {
  serverUrl: string;
  accountId: string;
  token: string;
}
interface SubmissionTransport {
  session(): SessionCredentials | null;
  request(
    endpoint: string,
    options?: RequestInit,
  ): Promise<{ ok: boolean; status: number; data: unknown; headers: Headers }>;
}

const statusCodes: Partial<Record<number, SubmissionErrorCode>> = {
  401: "not_authenticated",
  403: "forbidden",
  404: "not_found",
  409: "active_submission",
  422: "invalid_document",
};

export class SubmissionClient {
  private credentials?: SessionCredentials;
  private current?: ReviewSession;

  constructor(private transport: SubmissionTransport) {}

  context(): SubmissionResult<ReviewSession> {
    const credentials = this.transport.session();
    if (!credentials) {
      this.credentials = undefined;
      this.current = undefined;
      return { ok: false, error: { code: "not_authenticated" } };
    }
    if (
      !this.credentials ||
      this.credentials.token !== credentials.token ||
      this.credentials.accountId !== credentials.accountId ||
      this.credentials.serverUrl !== credentials.serverUrl
    ) {
      this.credentials = { ...credentials };
      this.current = {
        accountId: credentials.accountId,
        serverUrl: credentials.serverUrl,
        sessionId: randomUUID(),
      };
    }
    return { ok: true, data: { ...this.current! } };
  }

  private sessionFor(sessionId: string): SubmissionResult<ReviewSession> {
    const context = this.context();
    if (context.ok && sessionId !== context.data.sessionId)
      return { ok: false, error: { code: "session_changed" } };
    return context;
  }

  private isCurrent(session: ReviewSession) {
    const current = this.context();
    return current.ok && current.data.sessionId === session.sessionId;
  }

  private requestFailure(
    session: ReviewSession,
    received = false,
  ): SubmissionResult<never> {
    if (!this.isCurrent(session))
      return { ok: false, error: { code: "session_changed" } };
    return {
      ok: false,
      error: { code: received ? "invalid_response" : "request_failed" },
    };
  }

  private failure(status: number, data?: unknown): SubmissionResult<never> {
    if (status === 409 && data && typeof data === "object") {
      const conflict = record(data);
      const code = conflict.code;
      if (
        code === "daily_limit" ||
        code === "cloud_changed" ||
        code === "active_submission"
      ) {
        const retry = text(conflict.retry_at);
        return {
          ok: false,
          error: {
            code,
            status,
            ...(code === "daily_limit" && retry && Number.isFinite(Date.parse(retry))
              ? { retryAt: retry } : {}),
            ...(code === "active_submission" && conflict.submission_id != null
              ? { submissionId: id(conflict.submission_id) } : {}),
          },
        };
      }
    }
    if (
      status === 422 &&
      data &&
      typeof data === "object" &&
      "errors" in data
    ) {
      const errors = (data as { errors?: Record<string, unknown> }).errors;
      if (errors && typeof errors === "object" && "recipient_id" in errors)
        return { ok: false, error: { code: "invalid_recipient", status } };
    }
    const code = statusCodes[status] ?? "request_failed";
    return { ok: false, error: { code, status } };
  }

  async recipients(input: {
    sessionId: string;
  }): Promise<SubmissionResult<SubmissionRecipients>> {
    const context = this.sessionFor(input?.sessionId);
    if (!context.ok) return context;
    let received = false;
    try {
      const response = await this.transport.request("/submission/recipients");
      received = true;
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      const items = parseRecipients(response.data);
      return { ok: true, data: { session: context.data, items } };
    } catch {
      return this.requestFailure(context.data, received);
    }
  }

  async list(
    includeRevisionWork = false,
  ): Promise<SubmissionResult<SubmissionList>> {
    const context = this.context();
    if (!context.ok) return context;
    try {
      const response = await this.transport.request(
        includeRevisionWork
          ? "/submission?include_revision_work=1"
          : "/submission",
      );
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      try {
        return {
          ok: true,
          data: {
            ...parseSubmissionList(response.data),
            session: context.data,
          },
        };
      } catch {
        return { ok: false, error: { code: "invalid_response" } };
      }
    } catch {
      return this.requestFailure(context.data);
    }
  }

  async file(input: {
    sessionId: string;
    submissionId: string;
    documentId: string;
  }): Promise<SubmissionResult<SubmissionSnapshot>> {
    const context = this.context();
    if (!context.ok) return context;
    if (!input || typeof input !== "object")
      return { ok: false, error: { code: "invalid_response" } };
    if (input.sessionId !== context.data.sessionId)
      return { ok: false, error: { code: "session_changed" } };
    try {
      id(input.submissionId);
      id(input.documentId);
    } catch {
      return { ok: false, error: { code: "invalid_response" } };
    }
    try {
      const response = await this.transport.request(
        `/submission/${encodeURIComponent(input.submissionId)}/file`,
      );
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      const sha256 = response.headers.get("X-HighTex-SHA256")?.toLowerCase();
      const documentId = response.headers.get("X-Document-ID");
      if (
        !(response.data instanceof Uint8Array) ||
        !response.data.length ||
        !sha256 ||
        !/^[a-f0-9]{64}$/.test(sha256) ||
        documentId !== input.documentId
      ) {
        return { ok: false, error: { code: "invalid_response" } };
      }
      const actual = createHash("sha256").update(response.data).digest("hex");
      if (actual !== sha256)
        return { ok: false, error: { code: "integrity_failed" } };
      return {
        ok: true,
        data: {
          session: context.data,
          submissionId: input.submissionId,
          documentId,
          sha256,
          file: response.data,
        },
      };
    } catch {
      return this.requestFailure(context.data);
    }
  }

  async history(input: {
    sessionId: string;
    documentId: string;
  }): Promise<SubmissionResult<SubmissionHistory>> {
    const context = this.sessionFor(input?.sessionId);
    if (!context.ok) return context;
    let received = false;
    try {
      id(input.documentId);
      const response = await this.transport.request(
        `/submission/${encodeURIComponent(input.documentId)}`,
      );
      received = true;
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      const document = record(record(response.data).data);
      if (id(document.id) !== input.documentId)
        throw new Error("Document mismatch");
      return {
        ok: true,
        data: {
          session: context.data,
          documentId: input.documentId,
          ownerId: id(document.author),
          title: text(document.title) ?? "",
          items: documentSubmissions(document),
        },
      };
    } catch {
      return this.requestFailure(context.data, received);
    }
  }

  async reassign(input: SubmissionReassignment): Promise<SubmissionResult<string>> {
    const context = this.sessionFor(input?.sessionId);
    if (!context.ok) return context;
    try {
      const submissionId = id(input.submissionId);
      if (!/^[1-9][0-9]*$/.test(input.recipientId))
        return { ok: false, error: { code: "invalid_recipient" } };
      const response = await this.transport.request(`/submission/${submissionId}/recipient`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_id: input.recipientId }),
        signal: AbortSignal.timeout(30000),
      });
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      const assigned = record(record(response.data).data);
      if (
        id(assigned.document_id) !== input.documentId ||
        id(assigned.id) !== submissionId ||
        id(assigned.recipient_id) !== input.recipientId
      )
        return { ok: false, error: { code: "invalid_response" } };
      return { ok: true, data: submissionId };
    } catch {
      return this.requestFailure(context.data);
    }
  }

  async create(input: {
    requestId: string;
    archiveSha256: string;
    sessionId: string;
    documentId: string;
    recipientId: string;
  }): Promise<SubmissionResult<SubmissionSummary>> {
    const context = this.sessionFor(input?.sessionId);
    if (!context.ok) return context;
    try {
      id(input.documentId);
      if (!/^[1-9][0-9]*$/.test(input.recipientId ?? ""))
        return { ok: false, error: { code: "invalid_recipient" } };
      const response = await this.transport.request("/v2/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient_id: input.recipientId,
          document_id: input.documentId,
          request_id: input.requestId,
          archive_sha256: input.archiveSha256,
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      const submission = record(record(response.data).data);
      const document = record(submission.document);
      if (
        ![200, 201].includes(response.status) ||
        id(document.id) !== input.documentId
      )
        throw new Error("Document mismatch");
      const receipt = parseSingleSubmission(document, submission);
      if (
        receipt?.requestId !== input.requestId ||
        (response.status === 201 && receipt.recipientId !== input.recipientId)
      )
        throw new Error("Submission receipt mismatch");
      return { ok: true, data: receipt };
    } catch {
      return this.requestFailure(context.data);
    }
  }

  async detail(input: {
    sessionId: string;
    documentId: string;
    submissionId: string;
  }): Promise<SubmissionResult<SubmissionDetail>> {
    const context = this.sessionFor(input?.sessionId);
    if (!context.ok) return context;
    let received = false;
    try {
      id(input.submissionId);
      id(input.documentId);
      const response = await this.transport.request(
        `/submission/${encodeURIComponent(input.submissionId)}/detail`,
      );
      received = true;
      if (!this.isCurrent(context.data))
        return { ok: false, error: { code: "session_changed" } };
      if (!response.ok) return this.failure(response.status, response.data);
      const submission = record(record(response.data).data);
      const document = record(submission.document);
      if (
        id(document.id) !== input.documentId ||
        id(submission.id) !== input.submissionId ||
        !Array.isArray(submission.comment)
      )
        throw new Error("Submission mismatch");
      return {
        ok: true,
        data: {
          submission: parseSingleSubmission(document, submission),
          comments: parseSubmissionComments(
            submission.comment,
            input.submissionId,
          ),
        },
      };
    } catch {
      return this.requestFailure(context.data, received);
    }
  }
}
