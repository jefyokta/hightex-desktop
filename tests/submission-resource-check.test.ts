import { expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { readSnapshot } from "../src/review/snapshot-reader";
import { submissionContentFindings } from "../src/review/submission-content-findings";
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
const read = (content: JSONContent[]) =>
  readSnapshot(
    zipSync({
      "manifest.json": encode({
        schema_version: 2,
        format: "json",
        document: { id: "local", title: { id: "Thesis" }, category: "1" },
      }),
      "files/chapters/1.json": encode(content),
      "files/chapters/2.json": encode([
        {
          type: "paragraph",
          attrs: { id: "other-chapter" },
          content: [{ type: "text", text: "Methods" }],
        },
      ]),
    }),
    { kind: "local", filename: "fixture.hightex" },
  );

test("link findings use the shared URL policy and authored anchors across chapters without modifying marks", async () => {
  const links = [
    "javascript:alert(1)",
    "#missing",
    "#%ZZ",
    "",
    "#other-chapter",
    "#",
    "https://example.test/paper",
    "mailto:student@example.test",
  ];
  const snapshot = await read([
    {
      type: "paragraph",
      content: links.map((href) => ({
        type: "text",
        text: href || "empty",
        marks: [{ type: "link", attrs: { href } }],
      })),
    },
  ]);
  const original = JSON.stringify(snapshot.chapters);
  const findings = await submissionContentFindings(snapshot, category);
  expect(findings.map((item) => item.code)).toEqual(
    Array(4).fill("resource.link"),
  );
  expect(findings.map((item) => item.path)).toEqual([
    [1, 0],
    [1, 1],
    [1, 2],
    [1, 3],
  ]);
  expect(
    findings.every(
      (item) => item.chapterId === "local.1" && item.severity === "warning",
    ),
  ).toBeTrue();
  expect(JSON.stringify(snapshot.chapters)).toBe(original);
});

test("an already cancelled resource check stops before reading or allocating snapshot resources", async () => {
  const snapshot = await read([
    { type: "paragraph", content: [{ type: "text", text: "Source" }] },
  ]);
  const controller = new AbortController();
  controller.abort();
  await expect(
    submissionContentFindings(snapshot, category, {
      signal: controller.signal,
    }),
  ).rejects.toThrow();
});
