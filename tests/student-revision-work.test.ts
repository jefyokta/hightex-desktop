import { expect, test } from "bun:test";
import {
  parseSubmissionList,
  SubmissionClient,
} from "../electron/clients/submission-client";

const document = {
  id: "student-doc",
  title: "Fixture",
  author: 12,
  submission: [
    {
      id: 87,
      document_id: "student-doc",
      recipient_id: 24,
      status: "reviewed",
    },
  ],
};
const work = { document_id: "student-doc", submission_id: 87 };

test("student work is an optional checked target inside the existing recipient history", () => {
  expect(
    parseSubmissionList({ data: { document }, student_revision_work: work })
      .studentRevisionWork,
  ).toEqual({ documentId: "student-doc", submissionId: "87" });
  expect(
    parseSubmissionList({ data: { document }, student_revision_work: null })
      .studentRevisionWork,
  ).toBeNull();
  expect(
    parseSubmissionList({ data: { document } }).studentRevisionWork,
  ).toBeUndefined();
  expect(
    parseSubmissionList({
      data: { document: null },
      student_revision_work: null,
    }).items,
  ).toEqual([]);
});

test("student target rejects malformed, unrelated, recipient-less and wrong-audience metadata", () => {
  for (const target of [
    [],
    true,
    {},
    { ...work, document_id: "other" },
    { ...work, submission_id: 88 },
  ])
    expect(() =>
      parseSubmissionList({
        data: { document },
        student_revision_work: target,
      }),
    ).toThrow();
  const unassigned = {
    ...document,
    submission: [{ ...document.submission[0], recipient_id: null }],
  };
  expect(() =>
    parseSubmissionList({
      data: { document: unassigned },
      student_revision_work: work,
    }),
  ).toThrow();
  expect(() =>
    parseSubmissionList({ data: [document], student_revision_work: work }),
  ).toThrow();
  // Adding the student path must retain the advisor opt-in parser.
  expect(
    parseSubmissionList({ data: [document], ready_revision_submissions: [87] })
      .readyRevisionSubmissionIds,
  ).toEqual(["87"]);
});

test("work reads remain session-bound and never return a late target after account changes", async () => {
  let actor = {
    accountId: "12",
    serverUrl: "https://fixture.test/api/",
    token: "fixture",
  };
  const client = new SubmissionClient({
    session: () => actor,
    request: async (endpoint) => {
      expect(endpoint).toBe("/submission?include_revision_work=1");
      actor = { ...actor, accountId: "13", token: "changed" };
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        data: { data: { document }, student_revision_work: work },
      };
    },
  });
  expect(await client.list(true)).toEqual({
    ok: false,
    error: { code: "session_changed" },
  });
});
