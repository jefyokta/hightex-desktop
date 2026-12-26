import { getCloudErrorCode } from "../../sharable-types/cloud-error";
import { contentFingerprint } from "../../src/utils/htx/content-fingerprint";
import { createHash, randomUUID } from "node:crypto";
import { parseHighTex } from "@hightex/importer";
import type { CloudSyncClient } from "../clients/cloud-sync-client";
import type { SubmissionClient } from "../clients/submission-client";
import { submissionDocumentProblems } from "../../shared/submission-document";

interface WorkflowStore {
  read(): Record<string, SubmissionAttempt>;
  write(attempts: Record<string, SubmissionAttempt>): void;
}
const archiveHash = (file: Uint8Array) => createHash("sha256").update(file).digest("hex");
const awaitingResult = (attempt: SubmissionAttempt) =>
  attempt.state === "uncertain" || attempt.state === "unverified";

const fail = (code: string): never => {
  throw new Error(`submission_error:${code}`);
};

// Only upload artifacts made by the desktop exporter. Validation does not
// import a draft, read the actor profile, or change any compiler behavior.
const validateArtifact = (input: CloudPushInput) => {
  if (
    !(input.file instanceof Uint8Array) ||
    !input.file.length ||
    input.file.length > 64 * 1024 * 1024
  )
    return fail("invalid_document");
  try {
    const model = parseHighTex(input.file);
    if (
      model.document.id !== input.document.id ||
      String(model.document.category) !== input.document.category ||
      model.document.title !== input.document.title ||
      submissionDocumentProblems({
        title: input.document.title,
        profile: model.profile,
        chapters: model.chapters,
      }).length > 0
    )
      throw new Error("Incomplete artifact");
    return model;
  } catch {
    return fail("invalid_document");
  }
};

/** Receipts survive renderer navigation and restarts; retries never re-export. */
export class SubmissionWorkflow {
  private busy = false;

  constructor(
    private cloud: Pick<
      CloudSyncClient,
      "context" | "binding" | "push" | "list" | "pull"
    >,
    private submissions: Pick<
      SubmissionClient,
      "context" | "history" | "create" | "file" | "recipients"
    >,
    private store: WorkflowStore,
    private validateStored?: (input: {
      sessionId: string;
      file: Uint8Array;
      serverDocumentId: string;
    }) => Promise<void>,
  ) {}

  private context(sessionId: string) {
    const session = this.cloud.context();
    const review = this.submissions.context();
    if (
      session.sessionId !== sessionId ||
      !review.ok ||
      review.data.accountId !== session.accountId ||
      review.data.serverUrl !== session.serverUrl
    )
      return fail("session_changed");
    return { session, review: review.data };
  }

  private key(session: CloudSession) {
    return JSON.stringify([session.serverUrl, session.accountId]);
  }

  pending(sessionId: string): SubmissionAttempt | null {
    const { session } = this.context(sessionId);
    return structuredClone(this.store.read()[this.key(session)] ?? null);
  }

  private save(sessionId: string, attempt: SubmissionAttempt) {
    const { session } = this.context(sessionId);
    if (
      attempt.accountId !== session.accountId ||
      attempt.serverUrl !== session.serverUrl
    )
      return fail("session_changed");
    this.store.write({
      ...this.store.read(),
      [this.key(session)]: structuredClone(attempt),
    });
    return structuredClone(attempt);
  }

  private async recipient(sessionId: string, recipientId?: string) {
    if (!recipientId) return fail("recipient_required");
    const { review } = this.context(sessionId);
    const result = await this.submissions.recipients({
      sessionId: review.sessionId,
    });
    this.context(sessionId);
    if (!result.ok) return fail(result.error.code);
    const recipient = result.data.items.find((item) => item.id === recipientId);
    return recipient ?? fail("invalid_recipient");
  }

  private async history(sessionId: string, documentId: string) {
    const { session, review } = this.context(sessionId);
    const result = await this.submissions.history({
      sessionId: review.sessionId,
      documentId,
    });
    this.context(sessionId);
    if (!result.ok) return fail(result.error.code);
    if (result.data.ownerId !== session.accountId) return fail("forbidden");
    return result.data.items;
  }

  private async exclusive<T>(action: () => Promise<T>): Promise<T> {
    if (this.busy) return fail("busy");
    this.busy = true;
    try {
      return await action();
    } finally {
      this.busy = false;
    }
  }

  async prepare(input: SubmissionPrepareInput): Promise<SubmissionAttempt> {
    return this.exclusive(async () => {
      const { session } = this.context(input.sessionId);
      const previous = this.pending(input.sessionId);
      if (previous && (previous.state === "uploaded" || awaitingResult(previous)))
        return fail("pending_attempt");
      input = {
        ...input,
        document: structuredClone(input.document),
        file: new Uint8Array(input.file),
        replace: false,
      };
      const binding = this.cloud.binding(input.sessionId, input.document.id);
      if (
        !binding ||
        !input.expectedServerDocumentId ||
        binding.serverDocumentId !== input.expectedServerDocumentId
      )
        return fail("not_linked");
      const model = validateArtifact(input);
      const recipient = await this.recipient(
        input.sessionId,
        input.recipientId,
      );
      const baseline = await this.history(
        input.sessionId,
        binding.serverDocumentId,
      );
      if (
        baseline.some(
          (item) =>
            item.recipientId === input.recipientId &&
            item.status !== "reviewed",
        )
      )
        return fail("active_submission");
      if (recipient.retryAt && Date.parse(recipient.retryAt) > Date.now())
        return fail("daily_limit");
      const pushed = await this.cloud.push(input);
      this.context(input.sessionId);
      if (pushed.status === "conflict")
        return fail(pushed.requiresPull ? "pull_required" : "cloud_conflict");
      const contentSha256 = await contentFingerprint(model);
      return this.save(input.sessionId, {
        id: randomUUID(),
        recipientId: recipient.id,
        recipientName: recipient.name,
        recipientRoles: recipient.roles,
        serverUrl: session.serverUrl,
        accountId: session.accountId,
        localDocumentId: input.document.id,
        documentId: pushed.serverDocumentId,
        title: input.document.title,
        sha256: pushed.sha256,
        archiveSha256: archiveHash(input.file),
        ...(pushed.datesPending && { datesPending: true }),
        contentSha256,
        baseline: baseline.map((item) => item.id),
        state: "uploaded",
      });
    });
  }

  async submit(sessionId: string): Promise<SubmissionAttempt> {
    return this.exclusive(async () => {
      const attempt = this.pending(sessionId);
      if (!attempt || attempt.state !== "uploaded")
        return fail("check_history");
      await this.recipient(sessionId, attempt.recipientId);
      // A changed cloud version must never be submitted by retrying this receipt.
      const current = (await this.cloud.list(sessionId)).commits.find(
        (item) => item.type === "current",
      );
      if (
        current?.document_id !== attempt.documentId ||
        (!attempt.contentSha256 && current.sha256 !== attempt.sha256)
      )
        return fail("cloud_changed");
      const downloaded = await this.cloud.pull({
        sessionId,
        serverDocumentId: attempt.documentId,
      });
      this.context(sessionId);
      if (
        downloaded.status !== "downloaded" ||
        (attempt.contentSha256
          ? (await contentFingerprint(downloaded.file)) !==
            attempt.contentSha256
          : downloaded.sha256 !== attempt.sha256)
      )
        return fail("cloud_changed");
      await this.validateStored?.({
        sessionId,
        file: downloaded.file,
        serverDocumentId: attempt.documentId,
      });
      const archiveSha256 = archiveHash(downloaded.file);
      if (attempt.archiveSha256 && archiveSha256 !== attempt.archiveSha256)
        return fail("cloud_changed");
      const items = await this.history(sessionId, attempt.documentId);
      if (
        !attempt.archiveSha256 &&
        items.some((item) =>
          item.recipientId === attempt.recipientId && !attempt.baseline.includes(item.id))
      ) {
        this.save(sessionId, { ...attempt, state: "uncertain" });
        return this.resolve(sessionId);
      }
      if (
        items.some(
          (item) =>
            item.recipientId === attempt.recipientId &&
            item.status !== "reviewed",
        )
      )
        return this.save(sessionId, { ...attempt, state: "rejected", error: "active_submission" });
      attempt.archiveSha256 = archiveSha256;
      // Persist before POST: a timeout or app exit must not enable a blind retry.
      this.save(sessionId, {
        ...attempt,
        state: "uncertain",
        error: undefined,
      });
      const { review } = this.context(sessionId);
      const result = await this.submissions.create({
        requestId: attempt.id,
        archiveSha256,
        sessionId: review.sessionId,
        documentId: attempt.documentId,
        recipientId: attempt.recipientId!,
      });
      this.context(sessionId);
      if (result.ok) {
        this.save(sessionId, {
          ...attempt,
          state: "unverified",
          submissionId: result.data.id,
        });
      } else if (result.error.status === 409) {
        return this.save(sessionId, {
          ...attempt,
          state: "rejected",
          error: result.error.code,
          retryAt: result.error.retryAt,
          submissionId: result.error.submissionId,
        });
      } else if (
        [
          "forbidden",
          "invalid_document",
          "invalid_recipient",
          "not_found",
          "not_authenticated",
        ].includes(result.error.code)
      ) {
        return this.save(sessionId, {
          ...attempt,
          state: "uploaded",
          error: result.error.code,
        });
      } else {
        this.save(sessionId, {
          ...attempt,
          state: "uncertain",
          error: result.error.code,
        });
      }
      return this.resolve(sessionId);
    });
  }

  private async resolve(sessionId: string): Promise<SubmissionAttempt> {
    const attempt = this.pending(sessionId);
    if (!attempt) return fail("pending_missing");
    if (!awaitingResult(attempt)) return attempt;
    try {
      const items = await this.history(sessionId, attempt.documentId);
      // A known receipt survives reassignment. Only old receipts lack a request ID on the server.
      const recorded = items.find((item) => attempt.submissionId
        ? item.id === attempt.submissionId
        : item.requestId === attempt.id);
      if (recorded) {
        attempt.submissionId = recorded.id;
        attempt.state = "unverified";
        if (recorded.snapshotPurgedAt)
          return this.save(sessionId, { ...attempt, state: "purged", error: undefined });
        if (attempt.recipientId && recorded.recipientId !== attempt.recipientId)
          return this.save(sessionId, {
            ...attempt,
            state: "reassigned",
            recipientId: recorded.recipientId ?? undefined,
            recipientName: recorded.recipientName ?? undefined,
            recipientRoles: recorded.recipientRoles,
            error: undefined,
          });
      }
      if (!recorded && (attempt.submissionId || attempt.archiveSha256))
        return this.save(sessionId, { ...attempt, error: "check_history" });
      // Only older receipts may need to infer a candidate from the pre-upload history.
      const candidates = recorded
        ? [recorded]
        : items.filter((item) =>
            (!attempt.recipientId || item.recipientId === attempt.recipientId) &&
            !attempt.baseline.includes(item.id));
      const snapshots: SubmissionSnapshot[] = [];
      for (const item of candidates) {
        const { review } = this.context(sessionId);
        const result = await this.submissions.file({
          sessionId: review.sessionId,
          documentId: attempt.documentId,
          submissionId: item.id,
        });
        this.context(sessionId);
        if (!result.ok)
          return this.save(sessionId, { ...attempt, error: result.error.code });
        snapshots.push(result.data);
      }
      const matches: SubmissionSnapshot[] = [];
      for (const item of snapshots) {
        if (
          attempt.archiveSha256
            ? item.sha256 === attempt.archiveSha256
            : attempt.contentSha256
              ? (await contentFingerprint(item.file)) === attempt.contentSha256
              : item.sha256 === attempt.sha256
        )
          matches.push(item);
      }
      if (matches.length === 1)
        return this.save(sessionId, {
          ...attempt,
          state: "submitted",
          submissionId: matches[0].submissionId,
          snapshotSha256: matches[0].sha256,
          error: undefined,
        });
      if (snapshots.length === 1)
        return this.save(sessionId, {
          ...attempt,
          state: "mismatch",
          submissionId: snapshots[0].submissionId,
          snapshotSha256: snapshots[0].sha256,
          error: "snapshot_mismatch",
        });
      return this.save(sessionId, { ...attempt, error: "check_history" });
    } catch (error) {
      // Leave the durable receipt uncertain; this action never sends another POST.
      this.context(sessionId);
      return this.save(sessionId, {
        ...attempt,
        error:
          getCloudErrorCode(error) ??
          (error instanceof Error
            ? error.message.replace(/^submission_error:/, "")
            : "request_failed"),
      });
    }
  }

  reconcile(sessionId: string) {
    return this.exclusive(() => this.resolve(sessionId));
  }

  async discard(sessionId: string, acknowledgedId?: string) {
    return this.exclusive(async () => {
      const { session } = this.context(sessionId);
      const attempt = this.pending(sessionId);
      if (acknowledgedId && acknowledgedId !== attempt?.id) return fail("check_history");
      if (attempt && awaitingResult(attempt)) {
        // Closing a checked receipt only removes the local reminder. Never POST from here.
        if (!acknowledgedId) return fail("check_history");
        const checked = await this.resolve(sessionId);
        if (!awaitingResult(checked)) return;
        if (!checked.submissionId && checked.error !== "check_history") return fail("check_history");
      }
      this.context(sessionId);
      const attempts = { ...this.store.read() };
      delete attempts[this.key(session)];
      this.store.write(attempts);
    });
  }
}
