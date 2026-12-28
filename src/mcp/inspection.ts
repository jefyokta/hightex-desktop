import type { JSONContent } from "@tiptap/core";
import { createScanContext, plugins, scan, type ScanDiagnostic } from "@hightex/scanner";
import { documentReferenceUsage } from "@/editor/document/reference-usage";
import { scannerNodes } from "@/scanner/nodes";
import { textOf } from "@/utils/text-of";
import { sha256Text } from "@/utils/sha256";
import { sectionGuide } from "./chapter-guide";
import { writingWarnings } from "./warnings";
import type { ReadCall } from "../../shared/writing";

export type ChapterData = { chapter: string; title: string; blocks: JSONContent[]; attachment: boolean; abstract: boolean };
type Window = { offset?: number; limit?: number };

export function portion<T>(items: T[], { offset = 0, limit = 50 }: Window) {
  const page: T[] = [];
  let remaining = 500000;
  for (const item of items.slice(offset, offset + limit)) {
    const size = JSON.stringify(item).length;
    if (size > remaining) {
      if (!page.length) throw Error("A single result exceeds the response limit. Request a smaller source range.");
      break;
    }
    page.push(item);
    remaining -= size;
  }
  const next = offset + page.length;
  return { items: page, total: items.length, next: next < items.length ? next : null };
}

export function walkBlocks(chapters: ChapterData[]) {
  const entries: { node: JSONContent; parent?: JSONContent; chapter: string; path: number[] }[] = [];
  for (const { blocks, chapter } of chapters) {
    function walk(nodes: JSONContent[], path: number[], parent?: JSONContent) {
      nodes.forEach((node, i) => {
        const current = [...path, i];
        entries.push({ node, chapter, path: current, parent });
        if (node.content) walk(node.content, current, node);
      });
    }
    walk(blocks, []);
  }
  return entries;
}

export function tables(chapters: ChapterData[]) {
  const counts = new Map<string, number>();
  return walkBlocks(chapters).filter(item => item.node.type === "table").map(({ chapter, path, node, parent }) => {
    const index = counts.get(chapter) ?? 0;
    counts.set(chapter, index + 1);
    const figure = parent?.type === "figureTable" ? parent : undefined;
    return { chapter, path, index, id: figure?.attrs?.id ?? node.attrs?.id, rows: node.content?.length ?? 0,
      caption: textOf(figure?.content?.find(n => n.type === "figcaption")), node };
  });
}

export function tableData(chapters: ChapterData[], args: Extract<ReadCall, { name: "read_table" }>["args"]) {
  const table = tables(chapters.filter(c => c.chapter === args.chapter))[args.index];
  if (!table) throw Error("Table unavailable");
  const { node, ...meta } = table;
  const rows = (node.content ?? []).map((row, index) => ({ index, cells: (row.content ?? []).map(cell => ({
    header: cell.type === "tableHeader", colspan: cell.attrs?.colspan ?? 1, rowspan: cell.attrs?.rowspan ?? 1,
    text: textOf(cell, { preserveBlockBreaks: true }), content: cell.content ?? [],
  })) }));
  return { ...meta, ...portion(rows, args) };
}

export async function diagnostics(chapters: ChapterData[], args: Extract<ReadCall, { name: "get_diagnostics" }>["args"], signal?: AbortSignal) {
  const revision = await sha256Text(JSON.stringify(chapters));
  signal?.throwIfAborted();
  if (args.check === "template") {
    const items = chapters.flatMap(({ chapter, blocks, abstract }) =>
      writingWarnings(blocks, abstract).map(code => ({ chapter, code })));
    return { revision, coverage: ["numberedHeading", "standaloneTable", "literalKeywords"],
      unchecked: "Other template and institution-specific requirements", ...portion(items, args) };
  }
  const { items, checked, failed } = await scanChapters(chapters, signal);
  return { revision, scope: "editable chapter bodies", checked, failed, ...portion(items, args) };
}

export async function scanChapters(chapters: ChapterData[], signal?: AbortSignal) {
  const context = createScanContext({ chapters: chapters.map(c => ({
    id: c.chapter, numbering: c.chapter, title: c.title, attachment: c.attachment, content: scannerNodes(c.blocks),
  })) });
  const items: ScanDiagnostic[] = [];
  const checked: string[] = [], failed: string[] = [];
  for await (const event of scan(plugins, context, { signal })) {
    signal?.throwIfAborted();
    if (event.type === "result") { checked.push(event.id); items.push(...event.diagnostics); }
    if (event.type === "error") failed.push(event.id);
  }
  return { items, checked, failed };
}

export function inspect(chapters: ChapterData[], keys: string[], args: Extract<ReadCall, { name: "inspect_document" }>["args"]) {
  const report = args.report;
  if (report === "list_tables") return portion(tables(chapters).map(({ node: _, ...info }) => info), args);
  const nodes = walkBlocks(chapters);
  if (report === "list_equations") return portion(nodes.flatMap(({ node, chapter, path }) =>
    ["blockMath", "mathInline"].includes(node.type!) ? [{ chapter, path, id: node.attrs?.id,
      latex: node.attrs?.latex, inline: node.type === "mathInline" }] : []), args);
  if (report === "stats") {
    const counts = chapters.map(({ chapter, blocks }) => {
      const types = nodes.filter(n => n.chapter === chapter).map(n => n.node.type);
      const count = (name: string) => types.filter(t => t === name).length;
      return { chapter, words: textOf(blocks, { preserveBlockBreaks: true }).match(/\S+/gu)?.length ?? 0,
        paragraphs: count("paragraph"), tables: count("table"), images: count("image"),
        equations: count("mathInline") + count("blockMath"), citations: count("cite") };
    });
    const totals: Record<string, number> = {};
    for (const row of counts) for (const [name, value] of Object.entries(row))
      if (typeof value === "number") totals[name] = (totals[name] ?? 0) + value;
    return { scope: "editable chapter bodies", totals, ...portion(counts, args) };
  }
  if (report === "terminology" || report === "duplicate_content") {
    const entries = textGroups(nodes, report, args.key);
    return portion([...entries].filter(([, list]) => report === "terminology" || list.length > 1)
      .map(([key, list]) => ({ key, count: list.length, variants: [...new Set(list.map(i => i.text))].slice(0, 10),
        locations: list.slice(0, 20), moreLocations: list.length > 20 })), args);
  }
  const citations = report !== "cross_references" && report !== "broken_references";
  const list = usages(chapters, keys).filter(entry => (entry.kind === "citation") === citations &&
    (!args.key || args.key === entry.key));
  if (report === "unused_references") return { complete: false,
    coverage: "Only cited document records and staged draft records are visible. Other unused records cannot be determined.",
    ...portion(list.filter(entry => keys.includes(entry.key) && !entry.occurrences.length), args) };
  return portion(referenceLocations(nodes, keys, list, report.startsWith("broken_")), args);
}

export function textGroups(nodes: ReturnType<typeof walkBlocks>, report: "terminology" | "duplicate_content", filter?: string) {
  const entries = new Map<string, { chapter: string; path: number[]; text: string }[]>();
  for (const { node, chapter, path } of nodes) {
    if (node.type !== "paragraph" && node.type !== "heading") continue;
    const text = textOf(node).replace(/\s+/gu, " ").trim();
    const words = report === "terminology" ? (text.match(/[\p{L}\p{N}]+(?:[-.][\p{L}\p{N}]+)*/gu) ?? []) : [text];
    for (const word of words) {
      if (!word) continue;
      const key = word.toLowerCase();
      if (filter && filter.toLowerCase() !== key) continue;
      const list = entries.get(key) ?? [];
      list.push({ chapter, path, text: word });
      entries.set(key, list);
    }
  }
  return entries;
}

export function usages(chapters: ChapterData[], keys: string[]) {
  return documentReferenceUsage(chapters.map(c => ({ id: c.chapter, content: c.blocks })), Object.fromEntries(keys.map(k => [k, k])));
}

export function referenceLocations(nodes: ReturnType<typeof walkBlocks>, keys: string[],
  list: ReturnType<typeof documentReferenceUsage>, brokenOnly: boolean) {
  const anchors = new Set(nodes.flatMap(({ node }) => {
    const kind = ({ heading: "head", blockMath: "equation", figureTable: "figureTable", imageFigure: "imageFigure" } as Record<string, string>)[node.type!];
    return kind && node.attrs?.id ? [kind + ":" + node.attrs.id] : [];
  }));
  return list.flatMap(({ occurrences, ...entry }) => {
    const broken = entry.kind === "citation" ? !keys.includes(entry.key) : !anchors.has(entry.kind + ":" + entry.key);
    if (brokenOnly && !broken) return [];
    return occurrences.map(location => ({ ...entry, location, broken }));
  });
}

export function outline(chapters: ChapterData[], args: Window & { chapter?: string }) {
  return portion(chapters.filter(c => !args.chapter || args.chapter === c.chapter).flatMap(c => [
    { chapter: c.chapter, title: c.title, level: 1, start: 0, end: c.blocks.length },
    ...sectionGuide(c.blocks).map(section => ({ chapter: c.chapter, ...section })),
  ]), args);
}
