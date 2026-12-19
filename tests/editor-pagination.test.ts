import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import { paginationNode } from "../src/editor/pagination/measurement/node-layout";
import {
  DEFAULT_PAGINATION,
  mergePaginationOptions,
  paginationGeometry,
} from "../src/editor/pagination/options";
import {
  EDITOR_PAGE,
  PagePlanner,
  paginateUnits,
  recordPageBreak,
  type LayoutUnit,
} from "../src/editor/pagination/flow/page-planner";

const contentHeight = EDITOR_PAGE.height - 2 * EDITOR_PAGE.margin;

test("parent and table placement replay a single final block margin", () => {
  const layout = {
    pages: 2,
    breaks: [],
  } as import("../src/editor/pagination/flow/page-planner").PageLayout;
  recordPageBreak(layout, {
    from: 10,
    to: 100,
    top: 800,
    bottom: 900,
    kind: "block",
    marginTop: 6,
    height: 300,
  });
  recordPageBreak(layout, {
    from: 10,
    to: 100,
    top: 1100,
    bottom: 1200,
    kind: "block",
    marginTop: 306,
    height: 0.01,
  });
  expect(layout.breaks).toHaveLength(1);
  expect(layout.breaks[0].marginTop).toBe(6);
  expect(layout.breaks[0].height).toBeCloseTo(300.01);
});

test("extensions select existing layout behavior without a central node registry", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "block+" },
      text: {},
      paragraph: { group: "block", content: "text*" },
      grid: { group: "block", tableRole: "table" },
      futureWrapper: {
        group: "block",
        content: "paragraph grid",
        editorPagination: { kind: "table", content: "grid" },
      },
      futureFigure: {
        group: "block",
        content: "paragraph",
        editorPagination: { kind: "atomic" },
      },
    },
  });
  const paragraph = schema.node("paragraph", null, schema.text("Caption"));
  const grid = schema.node("grid");
  const wrapper = schema.node("futureWrapper", null, [paragraph, grid]);
  expect(paginationNode(paragraph, 0)).toBeUndefined();
  expect(paginationNode(grid, 7)).toEqual({
    kind: "table",
    node: grid,
    position: 7,
  });
  expect(paginationNode(wrapper, 10)).toEqual({
    kind: "table",
    node: grid,
    position: 11 + paragraph.nodeSize,
  });
  const atomic = schema.node("futureFigure", null, paragraph);
  expect(paginationNode(atomic, 4)).toEqual({
    kind: "atomic",
    node: atomic,
    position: 4,
  });
});

test("asymmetric margins control the usable page area and planner", () => {
  const page = paginationGeometry({
    margins: { top: 20, right: 25, bottom: 40, left: 35 },
  });
  expect(page.contentHeight).toBeCloseTo(((297 - 60) * 96) / 25.4);
  expect(page.contentWidth).toBeCloseTo((150 * 96) / 25.4);
  const small = paginationGeometry({ margins: { top: 60, bottom: 60 } });
  const units: LayoutUnit[] = [
    { from: 1, top: 0, bottom: 24, kind: "line" },
    { from: 2, top: 700, bottom: 724, kind: "line" },
  ];
  expect(paginateUnits(units).pages).toBe(1);
  expect(paginateUnits(units, small).pages).toBe(2);
});

test("option patches preserve other sides and table flags are independent", () => {
  const patch = mergePaginationOptions(
    { margins: { left: 40 }, repeatTableHeader: false },
    { margins: { top: 25 }, repeatTableCaption: false },
  );
  const page = paginationGeometry(patch);
  expect(page.margins.left).toBeCloseTo((40 * 96) / 25.4);
  expect(page.margins.top).toBeCloseTo((25 * 96) / 25.4);
  expect(page.margins.bottom).toBe(DEFAULT_PAGINATION.margins.bottom);
  expect(page.repeatTableHeader).toBe(false);
  expect(page.repeatTableCaption).toBe(false);
});

test("invalid margins fail before changing the layout", () => {
  for (const value of [-1, NaN, Infinity])
    expect(() => paginationGeometry({ margins: { top: value } })).toThrow();
  expect(() =>
    paginationGeometry({ margins: { left: 110, right: 110 } }),
  ).toThrow();
  expect(() =>
    paginationGeometry({ margins: { top: 150, bottom: 150 } }),
  ).toThrow();
});
const line = (from: number, top: number): LayoutUnit => ({
  from,
  top,
  bottom: top + 24,
  kind: "line",
});

test("an empty or exactly fitting chapter stays on one page", () => {
  expect(paginateUnits([]).pages).toBe(1);
  expect(paginateUnits([{ ...line(1, 0), bottom: contentHeight }])).toEqual({
    pages: 1,
    breaks: [],
  });
});

test("an exact two-line fit after a fractional move cannot move the same paragraph again", () => {
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 100.1 };
  const units = [
    { ...line(1, 90.3), bottom: 140.35, group: 1, lineIndex: 0, lineCount: 2 },
    { ...line(2, 140.35), bottom: 190.4, group: 1, lineIndex: 1, lineCount: 2 },
  ];
  for (const bottom of [190.4, 90.3 + geometry.contentHeight]) {
    const plan = paginateUnits([units[0], { ...units[1], bottom }], geometry);
    expect(plan.pages).toBe(2);
    expect(plan.breaks.map(cut => cut.from)).toEqual([1]);
  }
  const taller = paginateUnits([units[0], { ...units[1], bottom: 190.4 + 1 / 64 }], geometry);
  expect(taller.breaks.map(cut => cut.from)).toEqual([1, 2]);
});

test("an indivisible block already at the content start cannot gain space by moving", () => {
  const block: LayoutUnit = { kind: "block", from: 1, top: 0, bottom: contentHeight + 0.25 };
  expect(paginateUnits([block])).toEqual({ pages: 1, breaks: [] });
});

test("a natural gap advances the page without displacing the next line", () => {
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 100, stride: 124 };
  const plan = paginateUnits([line(1, 80), line(2, 328), line(3, 410)], geometry);
  expect(plan.pages).toBe(5);
  expect(plan.breaks.map(cut => [cut.from, cut.height])).toEqual([[1, 44], [3, 42]]);
});

test("a long paragraph continues over several pages without document edits", () => {
  const units = Array.from({ length: 120 }, (_, index) =>
    line(index * 50 + 1, index * 24),
  );
  const before = structuredClone(units);
  const result = paginateUnits(units);
  expect(result.pages).toBe(4);
  expect(result.breaks.map(({ from }) => from)).toEqual([1851, 3701, 5551]);
  expect(units).toEqual(before);
  let shift = 0;
  for (const unit of units) {
    shift += result.breaks.find(({ from }) => from === unit.from)?.height ?? 0;
    const top = unit.top + shift;
    const page = Math.floor(top / (EDITOR_PAGE.height + EDITOR_PAGE.gap));
    expect(unit.bottom + shift).toBeLessThanOrEqual(
      page * (EDITOR_PAGE.height + EDITOR_PAGE.gap) + contentHeight,
    );
  }
});

test("a heading moves with the first following line", () => {
  const heading: LayoutUnit = {
    from: 15,
    to: 25,
    top: contentHeight - 35,
    bottom: contentHeight - 11,
    kind: "block",
    keepWithNext: true,
  };
  const result = paginateUnits([heading, line(26, contentHeight - 5)]);
  expect(result.pages).toBe(2);
  expect(result.breaks[0].from).toBe(15);
  expect(result.breaks[0].kind).toBe("block");
  expect(result.decisions?.[0]).toMatchObject({
    kind: "break",
    from: 15,
    trigger: { from: 26 },
    reasons: ["overflow", "keep-with-next"],
    fromPage: 1,
    toPage: 2,
  });
});

test("a fitting figure moves as one block", () => {
  const figure: LayoutUnit = {
    from: 25,
    to: 30,
    top: contentHeight - 100,
    bottom: contentHeight + 200,
    kind: "block",
  };
  const result = paginateUnits([figure]);
  expect(result.pages).toBe(2);
  expect(result.breaks[0]).toMatchObject({ from: 25, to: 30 });
});

test("oversized units fail explicitly without presenting a clipped page", () => {
  expect(() =>
    paginateUnits([
      line(1, contentHeight - 10),
      {
        from: 20,
        to: 100,
        top: contentHeight + 20,
        bottom: 3 * contentHeight,
        kind: "block",
      },
    ]),
  ).toThrow("cannot fit a page");
});

function paragraph(count: number, top: number): LayoutUnit[] {
  return Array.from({ length: count }, (_, index) => ({
    ...line(100 + index, top + index * 24),
    group: 99,
    lineIndex: index,
    lineCount: count,
  }));
}

test("cached paragraphs follow fresh decisions at new positions and page boundaries", () => {
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 120, stride: 148 };
  const cached = new Set([99]);
  for (const reserved of [0, 24]) {
    for (const count of [2, 3, 4, 5, 6, 12]) {
      const exact = geometry.contentHeight - Math.min(count, 4) * 24;
      for (const top of [exact - 0.25, exact, exact + 1 / 64, 98, 121, 312]) {
        for (const forced of [false, true]) {
          const lines = paragraph(count, top);
          lines[0].breakBefore = forced;
          const units = [line(1, 0), ...lines, line(500, top + 24 * count)];
          const fresh = paginateUnits(units, geometry, reserved);
          expect(new PagePlanner(units, geometry, reserved, cached).plan()).toEqual(fresh);
        }
      }
    }
  }
});

test("heading lookahead still sees the cached paragraph's opening lines", () => {
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 120, stride: 148 };
  const units = [
    { ...line(1, 44), kind: "block" as const, keepWithNext: true },
    ...paragraph(3, 68),
    line(200, 140),
  ];
  const plan = new PagePlanner(units, geometry, 0, new Set([99])).plan();
  expect(plan).toEqual(paginateUnits(units, geometry));
  expect(plan.breaks[0].from).toBe(1);
});

test("a third line ending at 896px splits a four-line A4 paragraph two and two", () => {
  const lines = paragraph(4, 34 * 24 + 8);
  const plan = paginateUnits(lines);
  expect(plan.breaks.map(cut => cut.from)).toEqual([102]);
  expect(plan.decisions?.[0]).toMatchObject({
    reasons: ["overflow"],
    trigger: { from: 102 },
    beforeBottom: 896,
    limit: DEFAULT_PAGINATION.contentHeight,
  });
});

test("a short paragraph moves whole instead of leaving one line behind", () => {
  const result = paginateUnits(paragraph(3, contentHeight - 30));
  expect(result.breaks.map((item) => item.from)).toEqual([100]);
  expect(result.decisions?.[0]).toMatchObject({
    from: 100,
    trigger: { from: 101 },
    reasons: ["overflow", "short-paragraph"],
  });
});

test("a long paragraph leaves two lines on both sides of its break", () => {
  const result = paginateUnits(paragraph(5, contentHeight - 100));
  expect(result.breaks.map((item) => item.from)).toEqual([103]);
  expect(result.decisions?.[0]).toMatchObject({
    from: 103,
    trigger: { from: 104 },
    reasons: ["overflow", "widow"],
  });
  const long = paginateUnits(paragraph(100, contentHeight - 30));
  expect(long.breaks[0].from).toBe(100);
  expect(long.decisions?.[0]).toMatchObject({
    from: 100,
    trigger: { from: 101 },
    reasons: ["overflow", "orphan"],
  });
  expect(long.pages).toBe(4);
});

test("a heading follows the paragraph's two-line minimum", () => {
  const top = contentHeight - 60;
  const result = paginateUnits([
    { ...line(1, top), kind: "block", to: 10, keepWithNext: true },
    ...paragraph(5, top + 24),
  ]);
  expect(result.breaks.map((item) => item.from)).toEqual([1]);
});

test("a heading follows a short paragraph when its third line moves the paragraph whole", () => {
  const top = contentHeight - 80;
  const result = paginateUnits([
    { ...line(1, top), kind: "block", to: 10, keepWithNext: true },
    ...paragraph(3, top + 24),
  ]);
  expect(result.breaks.map((item) => item.from)).toEqual([1]);
});

test("first-line ink above its block aligns with the new content edge", () => {
  const unit: LayoutUnit = {
    ...paragraph(1, contentHeight - 40)[0],
    bottom: contentHeight + 10,
    anchor: { from: 99, to: 150, top: contentHeight - 30, marginTop: 0 },
  };
  const result = paginateUnits([unit]);
  const pageBreak = result.breaks[0];
  expect(pageBreak).toMatchObject({ from: 99, to: 150, kind: "block" });
  expect(unit.top + pageBreak.height).toBeCloseTo(
    EDITOR_PAGE.height + EDITOR_PAGE.gap,
  );
});

test("leading ink above its block aligns at the next content edge", () => {
  const unit: LayoutUnit = {
    from: 99,
    to: 150,
    top: 200,
    bottom: 1000,
    kind: "block",
    lineIndex: 0,
    lineCount: 1,
    anchor: { from: 99, to: 150, top: -20, marginTop: 0 },
  };
  const result = paginateUnits([unit]);
  const pageBreak = result.breaks[0];
  expect(pageBreak).toMatchObject({ from: 99, to: 150, kind: "block" });
  expect(unit.top + pageBreak.height).toBeCloseTo(
    EDITOR_PAGE.height + EDITOR_PAGE.gap,
  );
});

test("a leading anchor margin does not offset the first visible line", () => {
  const unit: LayoutUnit = {
    from: 99,
    to: 150,
    top: contentHeight - 20,
    bottom: contentHeight + 200,
    kind: "block",
    lineIndex: 0,
    lineCount: 1,
    anchor: { from: 99, to: 150, top: contentHeight - 40, marginTop: 50 },
  };
  const result = paginateUnits([unit]);
  const pageBreak = result.breaks[0];
  expect(pageBreak).toMatchObject({ from: 99, to: 150, kind: "block" });
  expect(unit.top + pageBreak.height).toBeCloseTo(
    EDITOR_PAGE.height + EDITOR_PAGE.gap,
  );
});

test("explicit breaks start a new page and do not create a blank page at its start", () => {
  const result = paginateUnits([
    line(1, 0),
    { ...line(10, 30), bottom: 30, kind: "block", to: 11, breakBefore: true },
    line(12, 30),
  ]);
  expect(result.breaks.map((item) => item.from)).toEqual([10]);
  expect(result.pages).toBe(2);
  expect(paginateUnits([{ ...line(1, 0), breakBefore: true }]).pages).toBe(1);
});

test("invalid geometry fails instead of creating a nonfinite spacer", () => {
  expect(() => paginateUnits([{ ...line(1, 0), bottom: NaN }])).toThrow();
  expect(() => paginateUnits([{ ...line(1, 0), bottom: -1 }])).toThrow();
});

test("consecutive headings stay with their first content line", () => {
  const top = contentHeight - 60;
  const result = paginateUnits([
    { ...line(1, top), kind: "block", to: 10, keepWithNext: true },
    { ...line(10, top + 24), kind: "block", to: 20, keepWithNext: true },
    line(21, top + 48),
  ]);
  expect(result.breaks).toHaveLength(1);
  expect(result.breaks[0].from).toBe(1);
});
