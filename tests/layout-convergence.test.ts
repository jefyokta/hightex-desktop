import { expect, test } from "bun:test";
import {
  LayoutConvergence,
  LayoutConvergenceError,
} from "../src/document-engine/layout/layout-convergence";
import type { PageLayout } from "../src/editor/pagination/flow/page-planner";
import { PaginationLayoutError } from "../src/exception/pagination-layout-error";

const rowPlan = (height: number): PageLayout => ({
  pages: 2,
  breaks: [],
  rows: [{ from: 12, to: 32, height }],
});

test("a repeated earlier plan can still settle on the fourth pass", () => {
  const convergence = new LayoutConvergence("doc.2");
  expect(convergence.record(rowPlan(40))).toBe("pending");
  expect(convergence.record(rowPlan(41))).toBe("pending");
  expect(convergence.record(rowPlan(40))).toBe("pending");
  expect(convergence.record(rowPlan(40))).toBe("stable");
});

test("two alternating row heights identify a cycle only on the fourth pass", () => {
  const convergence = new LayoutConvergence("doc.2");
  for (const height of [40, 40.125, 40])
    expect(convergence.record(rowPlan(height))).toBe("pending");

  let failure: unknown;
  try {
    convergence.record(rowPlan(40.125));
  } catch (error) {
    failure = error;
  }
  if (!(failure instanceof PaginationLayoutError)) throw failure ?? Error("Expected a layout error");
  expect(failure.range).toEqual({ from: 12, to: 32 });
  expect(failure.message).toContain("rows[0] height 40 → 40.125");
  expect(failure.message).toContain("A → B → A → B");
  expect(failure.cause).toBeInstanceOf(LayoutConvergenceError);
  expect(failure.cause).toMatchObject({ pattern: "oscillation" });
});

test("matching passes two and four alone do not establish oscillation", () => {
  const convergence = new LayoutConvergence("doc.2");
  for (const pages of [1, 2, 3]) convergence.record({ pages, breaks: [] });
  let failure: unknown;
  try {
    convergence.record({ pages: 2, breaks: [] });
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(LayoutConvergenceError);
  expect(failure).toMatchObject({ pattern: "unstable" });
});

test("a changing row retains its source range and exact last two measurements", () => {
  const convergence = new LayoutConvergence("doc.2");
  for (const height of [40, 41, 40]) convergence.record(rowPlan(height));
  let failure: unknown;
  try {
    convergence.record(rowPlan(40.125));
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(PaginationLayoutError);
  expect(failure).toMatchObject({
    range: { from: 12, to: 32 },
    message: expect.stringContaining("rows[0] height 40 → 40.125"),
    cause: { pattern: "unstable" },
  });
});

test("generated changes identify the template slot without inventing a source range", () => {
  const convergence = new LayoutConvergence("abstract");
  const generated: PageLayout["generated"] = [{
    slot: "root-1",
    height: 30,
    marginTop: 0,
    reasons: ["overflow"],
    movement: {
      fromPage: 1, toPage: 2, beforeTop: 90, beforeBottom: 110,
      limit: 100, targetTop: 120, displacement: 30,
    },
  }];
  const plan = { pages: 2, breaks: [], generated };
  convergence.record(plan);
  convergence.record(rowPlan(40));
  convergence.record(plan);
  expect(() => convergence.record({ pages: 1, breaks: [] }))
    .toThrow("generated[0] removed, template slot root-1");
});

test("a change in continuation markup never dumps the HTML into the error", () => {
  const convergence = new LayoutConvergence("doc.3");
  const plan = (html: string): PageLayout => ({
    pages: 2,
    breaks: [],
    furniture: [{ top: 120, left: 0, width: 90, html }],
  });
  for (const html of ["a", "b", "c"]) convergence.record(plan(html));
  expect(() => convergence.record(plan("<strong>private text</strong>")))
    .toThrow(/^Chapter doc\.3 pagination did not settle after 4 passes\. Pass 3 → 4, pages 2 → 2\. furniture\[0\] changed$/);
});
