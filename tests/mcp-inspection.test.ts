import { expect, test } from "bun:test";
import { diagnostics, inspect, outline, tableData } from "../src/mcp/inspection";

const text = (text: string) => ({ type: "text", text });
const paragraph = { type: "paragraph", content: [text("Satu istilah")] };
const heading = { type: "heading", attrs: { level: 2 }, content: [text("Ringkasan")] };
const table = { type: "figureTable", attrs: { id: "data" }, content: [
  { type: "figcaption", content: [text("Data awal")] },
  { type: "table", content: [
    { type: "tableRow", content: [
      { type: "tableHeader", attrs: { colspan: 2 }, content: [paragraph] },
    ] },
    { type: "tableRow", content: [{ type: "tableCell", content: [
      { type: "paragraph", content: [text("Sumber"), { type: "cite", attrs: { cite: "ada|hilang" } }] },
    ] }] },
  ] },
] };
const chapters = [{ chapter: "1", title: "Bab", blocks: [heading, paragraph, heading, table,
  { type: "blockMath", attrs: { id: "eq", latex: "x+1" } },
  { type: "paragraph", content: [{ type: "refComponent", attrs: { ref: "figureTable", link: "data" } }] },
], abstract: false, attachment: false }];

test("duplicate headings and paged rows retain original positions and header spans", () => {
  const page = outline(chapters, { offset: 1, limit: 1 });
  expect(page.items[0]).toMatchObject({ title: "Ringkasan", start: 0, end: 2 });
  expect(page.next).toBe(2);
  expect(outline(chapters, { offset: 2 }).items[0]).toMatchObject({ start: 2, end: 6 });
  const rows = tableData(chapters, { chapter: "1", index: 0, limit: 1 });
  expect(rows).toMatchObject({ id: "data", caption: "Data awal", total: 2, next: 1 });
  expect(rows.items[0].cells[0]).toMatchObject({ header: true, colspan: 2, text: "Satu istilah" });
  expect(() => tableData(chapters, { chapter: "2", index: 0 })).toThrow();
});

test("inspection follows nested citation keys, equation targets and table references", () => {
  const keys = ["ada", "tersisa"];
  expect(inspect(chapters, keys, { report: "broken_citations" }).items[0]).toMatchObject({
    key: "hilang", location: { chapterId: "1", path: [3, 1, 1, 0, 0, 1] },
  });
  expect(inspect(chapters, keys, { report: "unused_references" }).items[0]).toMatchObject({ key: "tersisa" });
  expect(inspect(chapters, keys, { report: "broken_references" }).total).toBe(0);
  expect(inspect(chapters, keys, { report: "cross_references" }).items[0]).toMatchObject({ key: "data", broken: false });
  expect(inspect(chapters, keys, { report: "list_equations" }).items[0]).toMatchObject({ latex: "x+1", path: [4] });
  expect(inspect(chapters, keys, { report: "stats" })).toMatchObject({ totals: { tables: 1, citations: 1, equations: 1 } });
  expect(inspect(chapters, keys, { report: "duplicate_content", key: "satu istilah" }).items[0]).toMatchObject({ count: 2 });
  expect(inspect([], [], { report: "stats" }).total).toBe(0);
});

test("diagnostics identify coverage, revision and cancellation", async () => {
  const result = await diagnostics(chapters, { check: "template" });
  expect(result.total).toBe(0);
  expect(result.revision).toBeTruthy();
  const scanned = await diagnostics(chapters, { check: "scanner" });
  expect(scanned.revision).toBe(result.revision);
  expect(scanned).toMatchObject({ failed: [] });
  await expect(diagnostics(chapters, {}, AbortSignal.abort())).rejects.toThrow();
});

test("local document health uses chapter revisions, real source locations and the same scanner", async () => {
  const { inspectHealth } = await import("../src/mcp/health");
  const data = [{ ...chapters[0], blocks: [...chapters[0].blocks,
    { type: "paragraph", content: [text("satu Istilah")] },
    { type: "heading", attrs: { level: 2 }, content: [text("1.1 Example")] },
  ] }];
  const report = await inspectHealth(data, ["ada"], new Map([["1", "latest"]]), new AbortController().signal);
  expect(report.results.citations[0].target).toEqual({ chapter: "1", revision: "latest", start: 3, end: 4 });
  expect(report.results.format[0].target?.start).toBe(7);
  expect(report.results.variants.map(row => row.message)).toContain("Istilah · istilah");
  expect(report.results.repeated.some(row => row.target?.start === 6)).toBeTrue();
  expect(report.failed).toEqual([]);
  await expect(inspectHealth(data, [], new Map(), AbortSignal.abort())).rejects.toThrow();
});
