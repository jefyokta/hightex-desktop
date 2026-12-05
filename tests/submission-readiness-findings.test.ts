import { expect, test } from "bun:test";
import { zipSync, strToU8 } from "fflate";
import { submissionContentFindings } from "../src/review/submission-content-findings";
import {
  archiveDiagnosticForEditor,
  archiveScannerOffsets,
  checkedChapterRevisions,
  submissionFindingRoute,
} from "../src/review/submission-check-navigation";
import { createArchiveScanSnapshot } from "../src/scanner/snapshot";
import { runScan } from "@hightex/scanner";
import { decodeScannerDiagnostic } from "../src/scanner/navigation";
import { readSnapshot } from "../src/review/snapshot-reader";
import { readSubmissionRevisionWork } from "../src/review/submission-revision-work";
import { editorTargetRoute } from "../src/workspaces/editor-navigation";
import type { GuidanceRevision } from "../shared/guidance-contract";
import type { JSONContent } from "@tiptap/core";

const encode = (value: unknown) => strToU8(JSON.stringify(value));
const category: Category = {
  id: 1,
  name: "Thesis",
  variant: "thesis",
  chapters: [
    { chapter: "1", title: "Introduction" },
    { chapter: "2", title: "Methods" },
  ],
};
const snapshot = (content: JSONContent[]) =>
  readSnapshot(
    zipSync({
      "manifest.json": encode({
        schema_version: 2,
        format: "json",
        document: { id: "local", title: { id: "Thesis" }, category: "1" },
      }),
      "files/chapters/1.json": encode(content),
    }),
    { kind: "local", filename: "fixture.hightex" },
  );

test("recoverable missing resources use existing resolvers and empty configured sections stay advisory", async () => {
  const source = await snapshot([
    {
      type: "paragraph",
      attrs: { id: "paragraph" },
      content: [
        { type: "cite", attrs: { cite: "missing" } },
        {
          type: "refComponent",
          attrs: { ref: "imageFigure", link: "missing" },
        },
        { type: "variable", attrs: { name: "missing" } },
        { type: "mathInline", attrs: { latex: "\\invalidcommandXYZ" } },
      ],
    },
    { type: "image", attrs: { id: "picture", src: "missing", width: 200 } },
  ]);
  const original = JSON.stringify(source.chapters);
  const findings = await submissionContentFindings(source, category);
  expect(findings.map((item) => item.code).sort()).toEqual([
    "resource.citation",
    "resource.image",
    "resource.math",
    "resource.reference",
    "resource.variable",
    "section.empty",
  ]);
  expect(findings.every((item) => item.severity === "warning")).toBeTrue();
  expect(findings.find((item) => item.code === "resource.image")).toMatchObject(
    { chapterId: "local.1", nodeId: "picture" },
  );
  expect(JSON.stringify(source.chapters)).toBe(original);
});

test("manual citations, resolved variables and valid formulas are not reported as missing", async () => {
  const source = await snapshot([
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Content " },
        {
          type: "cite",
          attrs: { manual: true, text: "Student", year: "2026" },
        },
        { type: "variable", attrs: { name: "title" } },
        { type: "mathInline", attrs: { latex: "x^2" } },
      ],
    },
  ]);
  expect(
    (
      await submissionContentFindings(source, {
        ...category,
        chapters: category.chapters.slice(0, 1),
      })
    ).map((item) => item.code),
  ).toEqual([]);
});

test("finding routes carry the raw checked chapter revision and reject cross-document destinations", async () => {
  const source = await snapshot([
    {
      type: "paragraph",
      attrs: { id: "p" },
      content: [{ type: "text", text: "Content" }],
    },
  ]);
  const revisions = await checkedChapterRevisions(source, [
    "local.1",
    "local.2",
  ]);
  const diagnostic = {
    code: "test",
    pluginId: "punctuation",
    severity: "warning" as const,
    message: "Check",
    chapterId: "local.1",
    path: [1],
    nodeId: "p",
  };
  const route = submissionFindingRoute("local", diagnostic, revisions)!;
  const parsed = new URL(route, "https://fixture.test");
  expect(
    decodeScannerDiagnostic(parsed.searchParams.get("diagnostic")!)
      ?.chapterRevision,
  ).toBe(revisions["local.1"]);
  expect(editorTargetRoute("local", route)).toBe(route);
  expect(
    submissionFindingRoute("other", diagnostic, revisions),
  ).toBeUndefined();
  for (const target of [
    "https://evil.test/document/local/1",
    "/document/other/1",
    "/document/local/print",
    "/document/local/1?url=https://evil.test",
    "/profile",
  ])
    expect(() => editorTargetRoute("local", target)).toThrow();
  expect(revisions["local.2"]).toMatch(/^[a-f0-9]{64}$/);
});

test("navigation offsets account for generated editor headings without scanning synthetic attachment content", async () => {
  const source = await snapshot([
    {
      type: "paragraph",
      content: [{ type: "text", text: "Kalimat,tanpa spasi." }],
    },
  ]);
  const report = await runScan(createArchiveScanSnapshot(source, category));
  const diagnostic = report.diagnostics.find(
    (item) => item.pluginId === "punctuation",
  )!;
  const original = JSON.stringify(diagnostic),
    offsets = archiveScannerOffsets(source, category);
  expect(
    report.diagnostics.some((item) => item.chapterId === "local.attachment"),
  ).toBeFalse();
  expect(diagnostic.path?.[0]).toBe(0);
  expect(archiveDiagnosticForEditor(diagnostic, offsets).path?.[0]).toBe(1);
  expect(JSON.stringify(diagnostic)).toBe(original);
  const headed = await snapshot([
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Introduction" }],
    },
  ]);
  expect(archiveScannerOffsets(headed, category)["local.1"]).toBe(0);
});

const revisionFixture = () => {
  const cloud = {
      sessionId: "cloud",
      accountId: "12",
      serverUrl: "https://fixture.test/api/",
    },
    review = { ...cloud, sessionId: "review" };
  const requests: string[] = [];
  const item = (id: string, recipientId = "24"): SubmissionSummary => ({
    id,
    recipientId,
    documentId: "remote",
    ownerId: "12",
    title: "Fixture",
    studentName: "Student",
    status: "reviewed",
    createdAt: null,
    reviewedAt: null,
    recipientName: "Advisor",
    recipientRoles: {},
    snapshotPurgedAt: "2026-12-01",
  });
  const make = (
    id: string,
    submissionId: string,
    status: GuidanceRevision["status"],
    reviewerId = "24",
  ): GuidanceRevision => ({
    id,
    submissionId,
    reviewerId,
    status,
    version: 1,
    instruction: id,
    createdAt: null,
    events: [],
    anchor: {
      chapterId: "1",
      path: [0],
      snapshotSha256: "a".repeat(64),
      quote: "source",
    },
  });
  const sources: Parameters<typeof readSubmissionRevisionWork>[2] = {
    cloud: {
      context: async () => cloud,
      binding: async () => ({
        ...cloud,
        localDocumentId: "local",
        serverDocumentId: "remote",
        baseSha256: "base",
      }),
    },
    submission: {
      context: async () => ({ ok: true, data: review }),
      history: async () => ({
        ok: true,
        data: {
          session: review,
          documentId: "remote",
          ownerId: "12",
          items: [item("8"), item("10"), item("11", "25")],
        },
      }),
      revisions: {
        list: async (input) => {
          requests.push(input.submissionId);
          return {
            ok: true,
            data: {
              ...input,
              session: review,
              recipientId: "24",
              canManage: false,
              canProgress: true,
              items: [
                make("open-" + input.submissionId, input.submissionId, "open"),
                make("ready", input.submissionId, "ready"),
                make("resolved", input.submissionId, "resolved"),
                make("other-reviewer", input.submissionId, "in_progress", "25"),
              ],
            },
          };
        },
      },
    },
  };
  return { sources, requests };
};

test("author work includes older and purged submissions for only the selected current recipient", async () => {
  const { sources, requests } = revisionFixture();
  const result = await readSubmissionRevisionWork(
    "local",
    "24",
    sources,
    new AbortController().signal,
  );
  expect(requests).toEqual(["8", "10"]);
  expect(result.checked).toBeTrue();
  expect(result.items.map((item) => item.revision.id)).toEqual([
    "open-8",
    "open-10",
  ]);
});

test("failed revision listing is unknown, inactive recipient work is omitted and cancellation stops later requests", async () => {
  const { sources } = revisionFixture();
  sources.submission.revisions.list = async () => ({
    ok: false,
    error: { code: "forbidden" },
  });
  expect(
    await readSubmissionRevisionWork(
      "local",
      "24",
      sources,
      new AbortController().signal,
    ),
  ).toEqual({ checked: false, items: [] });
  const inactive = revisionFixture(),
    original = inactive.sources.submission.revisions.list;
  inactive.sources.submission.revisions.list = async (input) => {
    const result = await original(input);
    if (result.ok) result.data.canProgress = false;
    return result;
  };
  expect(
    (
      await readSubmissionRevisionWork(
        "local",
        "24",
        inactive.sources,
        new AbortController().signal,
      )
    ).items,
  ).toEqual([]);
  const cancelled = revisionFixture(),
    controller = new AbortController(),
    list = cancelled.sources.submission.revisions.list;
  cancelled.sources.submission.revisions.list = async (input) => {
    const result = await list(input);
    controller.abort();
    return result;
  };
  await expect(
    readSubmissionRevisionWork(
      "local",
      "24",
      cancelled.sources,
      controller.signal,
    ),
  ).rejects.toThrow();
  expect(cancelled.requests).toEqual(["8"]);
});
