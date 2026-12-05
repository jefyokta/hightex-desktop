import { expect, test } from "bun:test";
import { readLocalSubmissionHistory } from "../src/review/local-submission-history";
import { readDocumentVersions } from "../src/cloud/document-versions";

const cloud = {
  accountId: "12",
  serverUrl: "https://fixture.test/api/",
  sessionId: "cloud-nonce",
};
const session = { ...cloud, sessionId: "review-nonce" };
const binding: CloudBinding = {
  ...cloud,
  localDocumentId: "local",
  serverDocumentId: "remote",
  baseSha256: "base",
};
const row = (
  id: string,
  recipientId = "24",
  documentId = "remote",
): SubmissionSummary => ({
  id,
  recipientId,
  documentId,
  ownerId: "12",
  title: "Fixture",
  studentName: "Student",
  status: "reviewed",
  createdAt: null,
  reviewedAt: null,
  recipientName: `Advisor ${recipientId}`,
  recipientRoles: {},
  snapshotPurgedAt: null,
});
const fixture = () => {
  const requests: unknown[] = [];
  const sources: Parameters<typeof readLocalSubmissionHistory>[1] = {
    cloud: {
      context: async () => cloud,
      binding: async (nonce, id) => {
        requests.push({ kind: "binding", nonce, id });
        return binding;
      },
    },
    submission: {
      context: async () => ({ ok: true, data: session }),
      history: async (input) => {
        requests.push(input);
        return {
          ok: true,
          data: {
            session,
            documentId: "remote",
            ownerId: "12",
            items: [
              row("8"),
              row("10"),
              row("9", "25"),
              row("99", "24", "other"),
              { ...row("100"), ownerId: "other" },
            ],
          },
        };
      },
    },
  };
  return { sources, requests };
};

test("cloud binding and review history use their own nonce; latest target stays per recipient and source", async () => {
  const { sources, requests } = fixture();
  const result = await readLocalSubmissionHistory("local", sources);
  expect(requests).toEqual([
    { kind: "binding", nonce: "cloud-nonce", id: "local" },
    { sessionId: "review-nonce", documentId: "remote" },
  ]);
  expect(result.latest.map((item) => item.id)).toEqual(["10", "9"]);
  expect(result.session).toEqual(session);
});

test("latest purged archive remains the target rather than silently using an older submission", async () => {
  const { sources } = fixture();
  sources.submission.history = async () => ({
    ok: true,
    data: {
      session,
      documentId: "remote",
      ownerId: "12",
      items: [row("8"), { ...row("10"), snapshotPurgedAt: "2026-12-04" }],
    },
  });
  expect(
    (await readLocalSubmissionHistory("local", sources)).latest[0],
  ).toMatchObject({ id: "10", snapshotPurgedAt: "2026-12-04" });
});

test("unlinked and cross-account sources never inherit another document history", async () => {
  const { sources } = fixture();
  sources.cloud.binding = async () => null;
  await expect(readLocalSubmissionHistory("local", sources)).rejects.toThrow(
    "unlinked",
  );
  sources.cloud.binding = async () => ({ ...binding, accountId: "other" });
  await expect(readLocalSubmissionHistory("local", sources)).rejects.toThrow(
    "session_changed",
  );
  sources.cloud.binding = async () => binding;
  sources.submission.context = async () => ({
    ok: true,
    data: { ...session, serverUrl: "https://other.test/api/" },
  });
  await expect(readLocalSubmissionHistory("local", sources)).rejects.toThrow(
    "session_changed",
  );
});

test("failed or mismatched history and late session changes do not become an empty successful check", async () => {
  const { sources } = fixture();
  sources.submission.history = async () => ({
    ok: false,
    error: { code: "forbidden" },
  });
  await expect(readLocalSubmissionHistory("local", sources)).rejects.toThrow(
    "forbidden",
  );
  const mismatch = fixture();
  mismatch.sources.submission.history = async () => ({
    ok: true,
    data: { session, documentId: "remote", ownerId: "other", items: [] },
  });
  await expect(
    readLocalSubmissionHistory("local", mismatch.sources),
  ).rejects.toThrow("session_changed");
  const late = fixture();
  let calls = 0;
  late.sources.submission.context = async () => ({
    ok: true,
    data: ++calls === 1 ? session : { ...session, sessionId: "changed" },
  });
  await expect(
    readLocalSubmissionHistory("local", late.sources),
  ).rejects.toThrow("session_changed");
});

test("editor version summary also reads history with the review nonce while retaining cloud version identity", async () => {
  const { sources, requests } = fixture();
  const result = await readDocumentVersions("local", {
    ...sources,
    cloud: {
      ...sources.cloud,
      list: async () => ({
        commits: [
          {
            id: 1,
            document_id: "remote",
            sha256: "base",
            type: "current",
            created_at: "2026-12-04",
            updated_at: "2026-12-04",
            meta: null,
            author: 12,
            message: "Fixture",
          },
        ],
      }),
    },
  });
  expect(requests[requests.length - 1]).toEqual({
    sessionId: "review-nonce",
    documentId: "remote",
  });
  expect(result.cloud).toBe("known");
  expect(result.session.sessionId).toBe("cloud-nonce");
  expect(result.submissions?.length).toBeGreaterThan(0);
});

test("unavailable review context remains unknown in version summary without hiding a valid cloud receipt", async () => {
  const { sources } = fixture();
  sources.submission.context = async () => ({
    ok: false,
    error: { code: "not_authenticated" },
  });
  sources.submission.history = async () => {
    throw Error("No review request without its context");
  };
  const result = await readDocumentVersions("local", {
    ...sources,
    cloud: { ...sources.cloud, list: async () => ({ commits: [] }) },
  });
  expect(result.cloud).toBe("missing");
  expect(result.submissions).toBeUndefined();
});
