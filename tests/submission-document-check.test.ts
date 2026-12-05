import { expect, test } from "bun:test";
import { zipSync, strToU8 } from "fflate";
import { runScan } from "@hightex/scanner";
import { submissionDocumentProblems } from "../shared/submission-document";
import { createArchiveScanSnapshot } from "../src/scanner/snapshot";
import { readSnapshot } from "../src/review/snapshot-reader";
import { Document } from "../src/editor/document";

const encode = (value: unknown) => strToU8(JSON.stringify(value));

test("submission requirements remain shared with the existing workflow, including non-text content", () => {
  expect(
    submissionDocumentProblems({
      title: " ",
      profile: { name: " ", nim: " " },
      chapters: [{ content: [{ type: "paragraph" }] }],
    }),
  ).toEqual(["title", "name", "nim", "content"]);
  const base = { title: "Thesis", profile: { name: "Student", nim: "001" } };
  for (const type of ["image", "blockMath", "mathInline"])
    expect(
      submissionDocumentProblems({
        ...base,
        chapters: [{ content: [{ type }] }],
      }),
    ).toEqual([]);
  expect(
    submissionDocumentProblems({
      ...base,
      chapters: [
        {
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Written content" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }),
  ).toEqual([]);
});

test("the actual scanner reads an immutable portable snapshot with chapter labels without activating an editor", async () => {
  const bytes = zipSync({
    "manifest.json": encode({
      schema_version: 2,
      format: "json",
      document: {
        id: "checked",
        title: { id: "Thesis" },
        category: "1",
        keywords: { id: [], en: [] },
      },
    }),
    "files/chapters/1.json": encode([
      {
        type: "paragraph",
        attrs: { id: "paragraph-1" },
        content: [{ type: "text", text: "Ini adalah kalimat,tanpa spasi." }],
      },
    ]),
    "files/chapters/2.json": encode([
      {
        type: "paragraph",
        content: [
          { type: "variable", attrs: { name: "name" } },
          { type: "text", text: " melanjutkan." },
        ],
      },
    ]),
  });
  const snapshot = await readSnapshot(bytes, {
    kind: "local",
    filename: "fixture.hightex",
  });
  const original = JSON.stringify(snapshot.chapters),
    instance = Document.instance,
    chapter = Document.current;
  const context = createArchiveScanSnapshot(snapshot, {
    id: 1,
    name: "Thesis",
    variant: "thesis",
    chapters: [
      { chapter: "1", title: "Introduction" },
      { chapter: "2", title: "Methods" },
    ],
  });
  expect(context.chapters.find((item) => item.id === "checked.2")?.title).toBe(
    "Methods",
  );
  const report = await runScan(context);
  expect(report.complete).toBeTrue();
  expect(report.errors).toEqual([]);
  expect(
    report.diagnostics.some(
      (item) =>
        item.chapterId === "checked.1" && item.pluginId === "punctuation",
    ),
  ).toBeTrue();
  expect(JSON.stringify(snapshot.chapters)).toBe(original);
  expect(Document.instance).toBe(instance);
  expect(Document.current).toBe(chapter);
});

test("an empty archive scan never bypasses the existing required-content check", async () => {
  const bytes = zipSync({
    "manifest.json": encode({
      schema_version: 2,
      format: "json",
      document: { id: "empty", title: { id: "Thesis" }, category: "1" },
    }),
    "files/chapters/1.json": encode([]),
  });
  const snapshot = await readSnapshot(bytes, {
    kind: "local",
    filename: "empty.hightex",
  });
  const report = await runScan(
    createArchiveScanSnapshot(snapshot, {
      id: 1,
      name: "Thesis",
      variant: "thesis",
      chapters: [],
    }),
  );
  expect(report.complete).toBeTrue();
  expect(report.diagnostics).toEqual([]);
  expect(
    submissionDocumentProblems({
      title: snapshot.document.title,
      profile: snapshot.document.profile,
      chapters: snapshot.chapters,
    }),
  ).toContain("content");
});
