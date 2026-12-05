import { expect, test } from "bun:test";
import {
  RevisionDraftStore,
  emptyRevisionDraft,
  rememberRevisionWrite,
  restoreRevisionWrite,
  revisionWriteApplied,
  acknowledgeRevisionWrite,
  type RevisionWrite,
} from "../src/review/revision-draft";
import type {
  GuidanceList,
  GuidanceRevision,
} from "../shared/guidance-contract";

const session = {
  sessionId: "session-before-restart",
  accountId: "advisor-one",
  serverUrl: "https://example.test/api/",
};
const target = {
  sessionId: session.sessionId,
  documentId: "doc-one",
  submissionId: "submission-one",
};
const anchor = {
  snapshotSha256: "a".repeat(64),
  chapterId: "1",
  path: [0],
  nodeId: "paragraph",
  quote: "Metode penelitian",
};
const memory = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
};
const item = (): GuidanceRevision => ({
  id: "revision-one",
  submissionId: target.submissionId,
  reviewerId: session.accountId,
  instruction: "Perjelas metode",
  anchor,
  status: "open",
  version: 1,
  createdAt: null,
  events: [],
});
const list = (revision: GuidanceRevision): GuidanceList => ({
  session,
  ...target,
  recipientId: session.accountId,
  canManage: true,
  canProgress: false,
  items: [revision],
});

test("restart restores drafts for the same stable account and target, isolated from all other scopes", () => {
  const storage = memory(),
    store = new RevisionDraftStore(session, target, storage);
  store.read();
  store.save({
    ...emptyRevisionDraft(),
    instruction: "Draft dosen",
    selected: "1:0",
    replies: { "revision-one": "Draft balasan" },
  });
  const restored = new RevisionDraftStore(
    { ...session, sessionId: "signed-in-again" },
    target,
    storage,
  ).read();
  expect(restored).toMatchObject({
    instruction: "Draft dosen",
    selected: "1:0",
    replies: { "revision-one": "Draft balasan" },
  });
  for (const changed of [
    { ...session, accountId: "other-account" },
    { ...session, serverUrl: "https://other.test/api/" },
  ])
    expect(new RevisionDraftStore(changed, target, storage).read()).toEqual(
      emptyRevisionDraft(),
    );
  for (const changed of [
    { ...target, documentId: "other-doc" },
    { ...target, submissionId: "other-submission" },
  ])
    expect(new RevisionDraftStore(session, changed, storage).read()).toEqual(
      emptyRevisionDraft(),
    );
});

test("pending identities and payloads survive restart without storing an expired session", () => {
  const storage = memory(),
    store = new RevisionDraftStore(session, target, storage);
  const write: RevisionWrite = {
    kind: "create",
    input: {
      ...target,
      id: "create-once",
      instruction: "Perjelas metode",
      anchor: structuredClone(anchor),
    },
  };
  const draft = rememberRevisionWrite(
    { ...store.read(), instruction: "Perjelas metode" },
    write,
  );
  store.save(draft);
  write.input.anchor.quote = "later mutation";
  const raw = storage.values.get(store.key)!;
  expect(raw).not.toContain(session.sessionId);
  const rebound = restoreRevisionWrite(
    new RevisionDraftStore(session, target, storage).read(),
    { ...target, sessionId: "new-session" },
  );
  expect(rebound).toMatchObject({
    kind: "create",
    input: { id: "create-once", sessionId: "new-session", anchor },
  });
});

test("only a matching acknowledgement clears its text and pending identity", () => {
  const write: RevisionWrite = {
    kind: "update",
    input: {
      ...target,
      revisionId: "revision-one",
      requestId: "reply-once",
      version: 1,
      action: "reply",
      message: "Jawaban",
    },
  };
  const draft = rememberRevisionWrite(
    {
      ...emptyRevisionDraft(),
      instruction: "Instruksi lain",
      replies: { "revision-one": " Jawaban ", "revision-two": "Tetap" },
    },
    write,
  );
  const result = acknowledgeRevisionWrite(draft, write);
  expect(result).toMatchObject({
    instruction: "Instruksi lain",
    replies: { "revision-two": "Tetap" },
  });
  expect(result.pending).toBeUndefined();
  expect(draft.replies["revision-one"]).toBe(" Jawaban ");
  expect(
    acknowledgeRevisionWrite(
      { ...draft, replies: { "revision-one": "Edited after sending" } },
      write,
    ).replies["revision-one"],
  ).toBe("Edited after sending");
});

test("a reused identity with another actor or payload cannot acknowledge the draft", () => {
  const write: RevisionWrite = {
    kind: "create",
    input: {
      ...target,
      id: "revision-one",
      instruction: "Perjelas metode",
      anchor,
    },
  };
  expect(revisionWriteApplied(write, list(item()))).toBeTrue();
  expect(
    revisionWriteApplied(
      write,
      list({ ...item(), reviewerId: "someone-else" }),
    ),
  ).toBeFalse();
  expect(
    revisionWriteApplied(
      write,
      list({ ...item(), anchor: { ...anchor, quote: "Different quote" } }),
    ),
  ).toBeFalse();
  const reply: RevisionWrite = {
    kind: "update",
    input: {
      ...target,
      revisionId: "revision-one",
      requestId: "reply-once",
      version: 1,
      action: "reply",
      message: "Jawaban",
    },
  };
  const event = {
    id: "event",
    requestId: "reply-once",
    authorId: session.accountId,
    author: null,
    action: "reply" as const,
    message: "Jawaban",
    createdAt: null,
  };
  expect(
    revisionWriteApplied(reply, list({ ...item(), events: [event] })),
  ).toBeTrue();
  expect(
    revisionWriteApplied(
      reply,
      list({ ...item(), events: [{ ...event, authorId: "other-account" }] }),
    ),
  ).toBeFalse();
});

test("unreadable local records remain untouched instead of being overwritten by empty state", () => {
  const storage = memory(),
    store = new RevisionDraftStore(session, target, storage);
  storage.values.set(store.key, '{"version":99,"instruction":"Preserve me"}');
  expect(() => store.read()).toThrow("Invalid revision draft");
  expect(() => store.save(emptyRevisionDraft())).toThrow("has not been read");
  expect(storage.values.get(store.key)).toContain("Preserve me");
});
