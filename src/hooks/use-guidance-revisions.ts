import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useRef, useState } from "react";
import type {
  GuidanceList,
  GuidanceRevision,
  GuidanceTarget,
  RevisionAction,
  RevisionAnchor,
} from "../../shared/guidance-contract";
import {
  RevisionDraftStore,
  emptyRevisionDraft,
  rememberRevisionWrite,
  restoreRevisionWrite,
  revisionWriteApplied,
  acknowledgeRevisionWrite,
  type RevisionDraft,
  type RevisionWrite,
} from "@/review/revision-draft";
import { t } from "@/utils/lang";
export type { RevisionWrite } from "@/review/revision-draft";

type Journal = { key: string; store: RevisionDraftStore; draft: RevisionDraft };

/** One authenticated target owns draft storage, reads and explicit write retries. */
export function useGuidanceRevisions(
  target?: GuidanceTarget,
  onAccessDenied?: (code: SubmissionErrorCode) => void,
) {
  const key = JSON.stringify([
    target?.sessionId,
    target?.documentId,
    target?.submissionId,
  ]);
  const [scope, setScope] = useState(key);
  const [state, setState] = useState<GuidanceList>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<RevisionDraft>(emptyRevisionDraft);
  const [draftError, setDraftError] = useState(false);
  const [retryable, setRetryable] = useState(false);
  const [confirmed, setConfirmed] = useState<RevisionWrite>();
  const generation = useRef(0);
  const activeTarget = useRef(key);
  activeTarget.current = key;
  const journal = useRef<Journal>();
  const operation = useRef<{ key: string; generation: number }>();
  const isCurrent = (request: number) =>
    request === generation.current && key === activeTarget.current;

  const save = (next: RevisionDraft) => {
    const current = journal.current;
    if (!current || current.key !== key) return false;
    current.draft = next;
    setDraft(next);
    try {
      current.store.save(next);
      setDraftError(false);
      return true;
    } catch {
      setDraftError(true);
      return false;
    }
  };
  const confirm = (write: RevisionWrite) => {
    if (journal.current?.key === key)
      save(acknowledgeRevisionWrite(journal.current.draft, write));
    setConfirmed(write);
    setRetryable(false);
  };
  const failure = (code: SubmissionErrorCode) => {
    setError(
      code === "state_changed"
        ? t("mentoring.changed")
        : t(`submission_review.errors.${code}`),
    );
    if (
      [
        "forbidden",
        "not_authenticated",
        "session_changed",
        "not_found",
      ].includes(code)
    ) {
      setState(undefined);
      onAccessDenied?.(code);
    }
  };

  const load = async (request: number) => {
    if (!target) return false;
    // Context supplies the stable account/server identity before any local draft is read.
    if (journal.current?.key !== key) {
      const context = await useIPC("hightex").hightex.submission.context();
      if (!isCurrent(request)) return false;
      if (!context.ok) {
        failure(context.error.code);
        return false;
      }
      if (context.data.sessionId !== target.sessionId) {
        failure("session_changed");
        return false;
      }
      try {
        const store = new RevisionDraftStore(
          context.data,
          target,
          localStorage,
        );
        const restored = store.read();
        journal.current = { key, store, draft: restored };
        setDraft(restored);
        setDraftError(false);
      } catch {
        setDraftError(true);
        return false;
      }
    } else save(journal.current.draft);
    const result =
      await useIPC("hightex").hightex.submission.revisions.list(target);
    if (!isCurrent(request)) return false;
    if (!result.ok) {
      failure(result.error.code);
      setRetryable(false);
      return false;
    }
    const data = result.data;
    setState(data);
    setError("");
    const pending = restoreRevisionWrite(journal.current!.draft, target);
    setRetryable(false);
    if (pending) {
      if (revisionWriteApplied(pending, data)) confirm(pending);
      else {
        const revision =
          pending.kind === "update"
            ? data.items.find((item) => item.id === pending.input.revisionId)
            : undefined;
        const canManage =
          data.canManage &&
          (pending.kind === "create" ||
            revision?.reviewerId === data.session.accountId);
        const canProgress =
          data.canProgress && revision?.reviewerId === data.recipientId;
        const allowed =
          pending.kind === "create"
            ? canManage && (data.canCreate ?? true)
            : pending.input.action === "reply"
              ? canManage || canProgress
              : ["ready", "in_progress"].includes(pending.input.action)
                ? canProgress
                : canManage;
        if (
          !allowed ||
          (pending.kind === "update" &&
            revision?.version !== pending.input.version)
        ) {
          save({ ...journal.current!.draft, pending: undefined });
          setError(t("mentoring.changed"));
        } else setRetryable(true);
      }
    }
    return true;
  };

  useEffect(() => {
    const request = ++generation.current;
    journal.current = undefined;
    setScope(key);
    setState(undefined);
    setDraft(emptyRevisionDraft());
    setDraftError(false);
    setRetryable(false);
    setConfirmed(undefined);
    setError("");
    setBusy(Boolean(target));
    void load(request)
      .catch(() => {
        if (isCurrent(request)) setError(t("mentoring.unavailable"));
      })
      .finally(() => {
        if (isCurrent(request)) setBusy(false);
      });
    return () => {
      generation.current++;
    };
  }, [target?.sessionId, target?.documentId, target?.submissionId]);

  const run = async (write?: RevisionWrite, retry = false) => {
    if (
      !target ||
      (operation.current?.key === key &&
        operation.current.generation === generation.current)
    )
      return false;
    const currentOperation = { key, generation: generation.current };
    operation.current = currentOperation;
    const request = generation.current;
    setBusy(true);
    setError("");
    try {
      if (!write) return await load(request);
      const current = journal.current;
      if (
        !state ||
        !current ||
        current.key !== key ||
        (current.draft.pending && !retry) ||
        (retry && !retryable)
      )
        return false;
      // Persist identity before crossing IPC. A failed local save sends nothing.
      const previous = current.draft;
      if (!save(rememberRevisionWrite(previous, write))) {
        current.draft = previous;
        setDraft(previous);
        return false;
      }
      setRetryable(false);
      const result =
        write.kind === "create"
          ? await useIPC("hightex").hightex.submission.revisions.create(
              write.input,
            )
          : await useIPC("hightex").hightex.submission.revisions.update(
              write.input,
            );
      if (!isCurrent(request)) return false;
      if (result.ok) {
        setState(result.data);
        if (revisionWriteApplied(write, result.data)) {
          confirm(write);
          return true;
        }
        setError(t("submission_review.errors.outcome_unknown"));
      } else {
        failure(result.error.code);
        const rejected =
          [
            "state_changed",
            "forbidden",
            "not_authenticated",
            "session_changed",
            "not_found",
          ].includes(result.error.code) || result.error.status === 422;
        if (rejected) {
          save({ ...current.draft, pending: undefined });
          // A conflict requires a fresh read before another action.
          setState(undefined);
        }
      }
      return false;
    } catch {
      if (isCurrent(request)) setError(t("mentoring.failed"));
      return false;
    } finally {
      if (operation.current === currentOperation) operation.current = undefined;
      if (isCurrent(request)) setBusy(false);
    }
  };

  const edit = (
    patch: Partial<Pick<RevisionDraft, "instruction" | "selected" | "selection" | "replies">>,
  ) => {
    const current = journal.current;
    if (current?.key === key) save({ ...current.draft, ...patch });
  };
  const create = (instruction: string, anchor: RevisionAnchor) =>
    target &&
    run({
      kind: "create",
      input: {
        ...target,
        id: crypto.randomUUID(),
        instruction: instruction.trim(),
        anchor: structuredClone(anchor),
      },
    });
  const update = (
    revision: GuidanceRevision,
    action: RevisionAction,
    message?: string,
  ) =>
    target &&
    run({
      kind: "update",
      input: {
        ...target,
        revisionId: revision.id,
        requestId: crypto.randomUUID(),
        version: revision.version,
        action,
        message: message?.trim(),
      },
    });
  const visible = scope === key;
  return {
    state: visible ? state : undefined,
    busy: visible ? busy : Boolean(target),
    error: visible ? error : "",
    draft: visible ? draft : emptyRevisionDraft(),
    draftError: visible && draftError,
    pending: visible && Boolean(draft.pending),
    retryable: visible && retryable,
    confirmed: visible ? confirmed : undefined,
    edit,
    setReply: (id: string, value: string) => {
      if (journal.current?.key === key)
        edit({ replies: { ...journal.current.draft.replies, [id]: value } });
    },
    create,
    update,
    refresh: () => run(),
    retry: () => {
      const pending =
        target && journal.current?.key === key
          ? restoreRevisionWrite(journal.current.draft, target)
          : undefined;
      return visible && pending ? run(pending, true) : undefined;
    },
  };
}
