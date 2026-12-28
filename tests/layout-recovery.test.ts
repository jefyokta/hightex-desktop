import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { FlowCache } from "../src/pagination-engine/flow/flow-cache";
import type { PageLayout } from "../src/pagination-engine/flow/page-planner";
import * as convergence from "../src/document-engine/layout/layout-convergence";
import { PaginationLayoutError } from "../src/exception/pagination-layout-error";
import { loadSource } from "./helpers/load-source";

const schema = new Schema({ nodes: { doc: {}, text: {} } });
const source = schema.node("doc");

// Exercise the compiler's real loop with controlled measurements, without a DOM.
function paginate(plans: PageLayout[], cancelAt?: number) {
  const controller = new AbortController();
  const caches: FlowCache[] = [];
  const applied: PageLayout[] = [];
  const chapter = {
    applyLayout(_source: unknown, plan: PageLayout) {
      applied.push(plan);
    },
    get layout() {
      return applied[applied.length - 1];
    },
  };
  interface Compiler {
    flow: FlowCache;
    paginate(
      chapter: object,
      input: { sectionId: string; source: typeof source },
      signal: AbortSignal,
    ): Promise<PageLayout>;
  }
  const { ChapterLayoutCompiler } = loadSource<{ ChapterLayoutCompiler: new (mount: () => never) => Compiler }>(
    new URL("../src/document-engine/layout/chapter-compiler.ts", import.meta.url),
    {
      "@/pagination-engine/measurement/measure-chapter": {
        measureEditor(_view: unknown, cache: FlowCache) {
          const plan = plans[caches.length];
          if (!plan) throw Error("Unexpected extra pass");
          caches.push(cache);
          cache.set(source, 400, "style", [{ from: 0, top: 0, bottom: 24 }]);
          cache.setFurniture(source, "header", { height: 24, html: "", compact: false });
          if (caches.length === cancelAt) controller.abort();
          return plan;
        },
      },
      "@/pagination-engine/flow/text-flow": { FlowCache },
      "./layout-convergence": convergence,
      "./layout-session": { SectionLayoutSession: class {} },
      "@/exception/pagination-layout-error": { PaginationLayoutError },
      "@/pagination-engine/options": {},
      "@/compiler/print-resources": {},
      "@/document-engine/resources/fonts": {},
      "@/utils/sha256": {},
      "@/utils/abortable": {},
      "../composition/section-composition": {},
      "./source-locator": {},
      "../projection/source-map": {},
      "./layout-effects": {},
      "./layout-decisions": {},
      "../projection/section-viewport": {},
      "../category": {},
    },
  );
  const compiler = new ChapterLayoutCompiler(() => { throw Error("Unexpected mount"); });
  const result = compiler.paginate(chapter, { sectionId: "doc.1", source }, controller.signal);
  return { result, caches, applied, shared: compiler.flow, signal: controller.signal };
}

const row = (height: number): PageLayout => ({
  pages: 2,
  breaks: [],
  rows: [{ from: 2, to: 12, height }],
});

test("a fresh retry needs two independent matches even if the last cached plan matches", async () => {
  const { result, caches, shared } = paginate([40, 41, 40, 41, 41, 41].map(row));
  expect(await result).toEqual(row(41));
  expect(caches).toHaveLength(6);
  expect(caches.slice(0, 4).every((cache) => cache === shared)).toBe(true);
  expect(new Set([shared, caches[4], caches[5]]).size).toBe(3);
  expect(shared.get(source, 400, "style")).toBeUndefined();
  expect(shared.getFurniture(source, "header")).toBeUndefined();
});

test("persistent oscillation stops after one retry and retains both diagnostics", async () => {
  const { result, caches } = paginate([40, 41, 40, 41, 50, 51, 50, 51].map(row));
  const failure = await result.catch((error: unknown) => error);
  expect(caches).toHaveLength(8);
  expect(failure).toBeInstanceOf(PaginationLayoutError);
  expect(failure).toMatchObject({
    range: { from: 2, to: 12 },
    message: expect.stringContaining("height 50 → 51"),
    cause: {
      pattern: "oscillation",
      cause: { message: expect.stringContaining("height 40 → 41") },
    },
  });
});

test("page-only oscillation retries, while ordinary instability keeps the original budget", async () => {
  const pages = (pages: number): PageLayout => ({ pages, breaks: [] });
  const recovered = paginate([1, 2, 1, 2, 3, 3].map(pages));
  expect(await recovered.result).toEqual(pages(3));
  const unstable = paginate([1, 2, 3, 4].map(pages));
  await expect(unstable.result).rejects.toThrow("did not settle after 4 passes");
  expect(unstable.caches).toHaveLength(4);
});

test("cancellation before or during recovery stops without applying the cancelled pass", async () => {
  for (const pass of [4, 5]) {
    const task = paginate([40, 41, 40, 41, 50, 50].map(row), pass);
    const failure = await task.result.catch((error: unknown) => error);
    expect(failure).toBe(task.signal.reason);
    expect(task.caches).toHaveLength(pass);
    expect(task.applied).toHaveLength(pass - 1);
  }
});
