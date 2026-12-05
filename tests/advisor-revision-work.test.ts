import { expect, test } from "bun:test";
import {
  SubmissionClient,
  parseSubmissionList,
} from "../electron/clients/submission-client";
import {
  AdvisorClient,
  type AdvisorStoreData,
} from "../electron/clients/advisor-client";
import { advisorSubmissionWork } from "../src/review/advisor-work";

const document = (
  id = "doc",
  owner = 12,
  recipient = 24,
  status = "reviewed",
) => ({
  id,
  author: owner,
  title: id,
  author_data: { name: "Fixture student" },
  submission: [
    {
      id: owner,
      document_id: id,
      recipient_id: recipient,
      status,
      created_at: "2026-12-04T00:00:00Z",
    },
  ],
});
const credentials = {
  accountId: "24",
  serverUrl: "https://fixture.test/api/",
  token: "fixture-only",
};
const response = (data: unknown) => ({
  ok: true,
  status: 200,
  data,
  headers: new Headers(),
});

test("revision work is opt-in and old server responses remain readable", async () => {
  const requests: string[] = [];
  const client = new SubmissionClient({
    session: () => credentials,
    request: async (endpoint) => {
      requests.push(endpoint);
      return response({ data: [document()] });
    },
  });
  const legacy = await client.list();
  const work = await client.list(true);
  expect(requests).toEqual([
    "/submission",
    "/submission?include_revision_work=1",
  ]);
  expect(legacy.ok && legacy.data.readyRevisionSubmissionIds).toBeUndefined();
  expect(work.ok && work.data.items[0].id).toBe("12");
});

test("new work metadata accepts only IDs represented in the advisor inbox", () => {
  expect(
    parseSubmissionList({
      data: [document()],
      ready_revision_submissions: [12, "12"],
    }).readyRevisionSubmissionIds,
  ).toEqual(["12"]);
  for (const ready of [null, {}, ["missing"], ["../12"]])
    expect(() =>
      parseSubmissionList({
        data: [document()],
        ready_revision_submissions: ready,
      }),
    ).toThrow();
  expect(() =>
    parseSubmissionList({
      data: { document: document() },
      ready_revision_submissions: [12],
    }),
  ).toThrow();
});

test("directory work follows active mentorship and recipient filtering before reaching the renderer", async () => {
  let actor = credentials;
  const client = new SubmissionClient({
    session: () => actor,
    request: async () =>
      response({
        data: [
          document(),
          document("revoked", 13),
          document("other-recipient", 14, 99),
        ],
        ready_revision_submissions: [12, 13, 14],
      }),
  });
  let store: AdvisorStoreData = { documents: {}, pending: {}, completed: [] };
  const advisor = new AdvisorClient(client, {
    request: async () =>
      response({
        data: [12, 14].map((student) => ({
          advisor_id: 24,
          student_id: student,
          is_active: true,
          is_first_advisor: true,
          student: { id: student, name: "Fixture" },
        })),
      }),
    read: () => store,
    write: (value) => {
      store = value;
    },
  });
  const result = await advisor.directory();
  expect(result.ok && result.data.queue.map((item) => item.id)).toEqual(["12"]);
  expect(result.ok && result.data.readyRevisionSubmissionIds).toEqual(["12"]);
  actor = { ...credentials, accountId: "99", token: "changed" };
  const changed = await advisor.directory();
  expect(changed.ok).toBeFalse();
});

test("ready revisions lead pending work, oldest first, without mutating history or status", () => {
  const base = parseSubmissionList({ data: [document()] }).items[0];
  const queue = [
    {
      ...base,
      id: "2",
      status: "waiting_for_review" as const,
      createdAt: "2026-12-01",
    },
    { ...base, id: "10", createdAt: "2026-12-03" },
    { ...base, id: "3", createdAt: "2026-12-02" },
    { ...base, id: "4", createdAt: null },
    { ...base, id: "5", status: "on_review" as const, createdAt: null },
  ];
  const original = structuredClone(queue);
  expect(
    advisorSubmissionWork({
      queue,
      readyRevisionSubmissionIds: ["10", "3"],
    }).map((item) => item.id),
  ).toEqual(["3", "10", "2", "5"]);
  expect(advisorSubmissionWork({ queue }).map((item) => item.id)).toEqual([
    "2",
    "5",
  ]);
  expect(queue).toEqual(original);
});
