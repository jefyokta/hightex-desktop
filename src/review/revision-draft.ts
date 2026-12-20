import { sameRevisionRange, validRevisionRange } from "../../shared/guidance-contract";
import type {
  CreateRevision,
  GuidanceList,
  GuidanceTarget,
  RevisionAnchor,
  UpdateRevision,
} from "../../shared/guidance-contract";

export type RevisionWrite =
  | { kind: "create"; input: CreateRevision }
  | { kind: "update"; input: UpdateRevision };
type SavedWrite =
  | { kind: "create"; input: Omit<CreateRevision, keyof GuidanceTarget> }
  | { kind: "update"; input: Omit<UpdateRevision, keyof GuidanceTarget> };

export interface RevisionDraft {
  version: 1;
  instruction: string;
  selected: string;
  selection?: RevisionAnchor;
  replies: Record<string, string>;
  pending?: SavedWrite;
}

export const emptyRevisionDraft = (): RevisionDraft => ({
  version: 1,
  instruction: "",
  selected: "",
  replies: {},
});
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 4000;
const identity = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;
const anchor = (value: unknown): value is RevisionAnchor =>
  object(value) &&
  typeof value.snapshotSha256 === "string" &&
  /^[a-f0-9]{64}$/.test(value.snapshotSha256) &&
  identity(value.chapterId) &&
  Array.isArray(value.path) &&
  value.path.every((index) => Number.isSafeInteger(index) && index >= 0) &&
  typeof value.quote === "string" &&
  (value.range === undefined || validRevisionRange(value.range)) &&
  (value.nodeId === undefined || typeof value.nodeId === "string");

/** Local input boundary. Invalid records stay untouched so refresh cannot erase a draft. */
function decode(raw: string | null): RevisionDraft {
  if (raw === null) return emptyRevisionDraft();
  const value: unknown = JSON.parse(raw);
  if (
    !object(value) ||
    value.version !== 1 ||
    !text(value.instruction) ||
    typeof value.selected !== "string" ||
    (value.selection !== undefined && !anchor(value.selection)) ||
    !object(value.replies) ||
    !Object.values(value.replies).every(text)
  )
    throw Error("Invalid revision draft");
  if (value.pending !== undefined) {
    const write = value.pending;
    if (!object(write) || !object(write.input))
      throw Error("Invalid pending revision");
    const input = write.input;
    const valid =
      write.kind === "create"
        ? identity(input.id) && text(input.instruction) && anchor(input.anchor)
        : write.kind === "update" &&
          identity(input.revisionId) &&
          identity(input.requestId) &&
          Number.isSafeInteger(input.version) &&
          Number(input.version) > 0 &&
          ["open", "in_progress", "ready", "resolved", "reply"].includes(
            String(input.action),
          ) &&
          (input.message === undefined || text(input.message));
    if (!valid) throw Error("Invalid pending revision");
  }
  return value as unknown as RevisionDraft;
}

/** Stable account/server scope survives re-login; session credentials are never saved. */
export class RevisionDraftStore {
  readonly key: string;
  private loaded = false;
  constructor(
    session: ReviewSession,
    target: GuidanceTarget,
    private readonly storage: Pick<Storage, "getItem" | "setItem">,
  ) {
    this.key = `hightex:revisions:v1:${JSON.stringify([session.serverUrl, session.accountId, target.documentId, target.submissionId])}`;
  }
  read() {
    const draft = decode(this.storage.getItem(this.key));
    this.loaded = true;
    return draft;
  }
  save(draft: RevisionDraft) {
    if (!this.loaded) throw Error("Revision draft has not been read");
    this.storage.setItem(this.key, JSON.stringify(draft));
  }
}

export function rememberRevisionWrite(
  draft: RevisionDraft,
  write: RevisionWrite,
): RevisionDraft {
  // Request scope comes from the authenticated panel when restored, never from disk.
  const {
    sessionId: _session,
    documentId: _document,
    submissionId: _submission,
    ...input
  } = write.input;
  const pending = { kind: write.kind, input } as SavedWrite;
  return { ...draft, pending: structuredClone(pending) };
}

export function restoreRevisionWrite(
  draft: RevisionDraft,
  target: GuidanceTarget,
): RevisionWrite | undefined {
  return draft.pending
    ? ({
        kind: draft.pending.kind,
        input: { ...draft.pending.input, ...target },
      } as RevisionWrite)
    : undefined;
}

export function revisionWriteApplied(write: RevisionWrite, data: GuidanceList) {
  const revision = data.items.find(
    (item) =>
      item.id ===
      (write.kind === "create" ? write.input.id : write.input.revisionId),
  );
  if (!revision) return false;
  if (write.kind === "update")
    return revision.events.some(
      (event) =>
        event.requestId === write.input.requestId &&
        event.authorId === data.session.accountId &&
        event.action === write.input.action &&
        event.message === (write.input.message ?? null),
    );
  const actual = revision.anchor,
    expected = write.input.anchor;
  return (
    revision.reviewerId === data.session.accountId &&
    revision.instruction === write.input.instruction &&
    actual.snapshotSha256 === expected.snapshotSha256 &&
    actual.chapterId === expected.chapterId &&
    actual.nodeId === expected.nodeId &&
    actual.quote === expected.quote &&
    sameRevisionRange(actual.range, expected.range) &&
    JSON.stringify(actual.path) === JSON.stringify(expected.path)
  );
}

export function acknowledgeRevisionWrite(
  draft: RevisionDraft,
  write: RevisionWrite,
): RevisionDraft {
  const next = { ...draft, pending: undefined };
  if (
    write.kind === "create" &&
    draft.instruction.trim() === write.input.instruction
  ) {
    next.instruction = "";
    if (next.selection && sameRevisionRange(next.selection.range, write.input.anchor.range))
      delete next.selection;
  }
  if (
    write.kind === "update" &&
    write.input.action === "reply" &&
    draft.replies[write.input.revisionId]?.trim() === write.input.message
  ) {
    next.replies = { ...draft.replies };
    delete next.replies[write.input.revisionId];
  }
  return next;
}
