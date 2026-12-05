import { expect, test } from "bun:test";
import { readDocumentVersions } from "../src/cloud/document-versions";

const session: CloudSession = {
  sessionId: "session-one",
  accountId: "student-one",
  serverUrl: "https://example.test/api/",
};
const binding: CloudBinding = {
  ...session,
  localDocumentId: "local-one",
  serverDocumentId: "server-one",
  baseSha256: "base",
};
const commit: CommitListResponse["commits"][number] = {
  id: 1,
  document_id: "server-one",
  sha256: "base",
  type: "current",
  meta: null,
  author: 1,
  created_at: "2026-12-04T00:00:00Z",
  updated_at: "2026-12-04T00:00:00Z",
  message: "Fixture",
};
const submission = (
  id: string,
  recipientId: string,
  documentId = "server-one",
): SubmissionSummary => ({
  id,
  recipientId,
  documentId,
  title: "Fixture",
  studentName: null,
  ownerId: "student-one",
  status: "waiting_for_review",
  createdAt: null,
  reviewedAt: null,
  recipientName: "Advisor",
  recipientRoles: {},
  snapshotPurgedAt: null,
});
const sources = (): Parameters<typeof readDocumentVersions>[1] => ({
  cloud: {
    context: async () => session,
    binding: async () => binding,
    list: async () => ({ commits: [commit] }),
  },
  submission: {
    context: async () => ({ ok: true, data: session }),
    history: async () => ({
      ok: true,
      data: {
        session,
        documentId: "server-one",
        ownerId: "student-one",
        items: [
          submission("newest-first", "advisor-one"),
          submission("other-document", "advisor-two", "server-other"),
          submission("older-first", "advisor-one"),
          submission("newest-second", "advisor-two"),
        ],
      },
    }),
  },
});

test("remote receipts keep the newest submission for each recipient and do not claim editor equivalence", async () => {
  const result = await readDocumentVersions("local-one", sources());
  expect(result.cloud).toBe("known");
  expect(result.submissions?.map((item) => item.id)).toEqual([
    "newest-first",
    "newest-second",
  ]);
  expect(result.checkedAt).toBeGreaterThan(0);
});

test("changed or missing cloud versions retain separately checked submission records", async () => {
  const input = sources();
  input.cloud.list = async () => ({
    commits: [{ ...commit, sha256: "new-cloud-content" }],
  });
  expect((await readDocumentVersions("local-one", input)).cloud).toBe(
    "changed",
  );
  input.cloud.list = async () => ({ commits: [] });
  const missing = await readDocumentVersions("local-one", input);
  expect(missing.cloud).toBe("missing");
  expect(missing.submissions).toHaveLength(2);
});

test("a rejected history read remains unknown rather than an empty successful history", async () => {
  const input = sources();
  input.submission.history = async () => ({
    ok: false,
    error: { code: "forbidden" },
  });
  const result = await readDocumentVersions("local-one", input);
  expect(result.cloud).toBe("known");
  expect(result.submissions).toBeUndefined();
});

test("an unlinked document never inherits another cloud document's submission history", async () => {
  const input = sources();
  input.cloud.binding = async () => null;
  input.submission.history = async () => {
    throw Error("History must not be read");
  };
  const result = await readDocumentVersions("local-one", input);
  expect(result.cloud).toBe("unlinked");
  expect(result.commit).toBeUndefined();
  expect(result.submissions).toBeUndefined();
});

test("cross-account bindings and account switches discard a fetched remote summary", async () => {
  const input = sources();
  input.cloud.binding = async () => ({
    ...binding,
    accountId: "other-account",
  });
  await expect(readDocumentVersions("local-one", input)).rejects.toThrow(
    "session_changed",
  );
  const changed = sources();
  let reads = 0;
  changed.cloud.context = async () =>
    ++reads < 3 ? session : { ...session, sessionId: "new-session" };
  await expect(readDocumentVersions("local-one", changed)).rejects.toThrow(
    "session_changed",
  );
});
