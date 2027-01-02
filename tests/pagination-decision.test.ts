import type { PaginationTableCell } from "../src/pagination-engine/tables/table-source";
import { expect, test } from "bun:test";
import { Schema } from "@tiptap/pm/model";
import type { FlowLine } from "../src/pagination-engine/flow/text-flow";
import { tableBreaks } from "../src/pagination-engine/tables/table-breaks";
import { TableRows } from "../src/pagination-engine/tables/table-rows";
import type { LayoutSnapshot } from "../src/pagination-engine/measurement/layout-snapshot";
import { DEFAULT_PAGINATION } from "../src/pagination-engine/options";
import {
  paginateUnits,
  recordPageBreak,
  type PageLayout,
} from "../src/pagination-engine/flow/page-planner";

const schema = new Schema({
  nodes: { doc: { content: "cell+" }, text: {}, cell: {} },
});
function cell(top: number, forced = false, count = 5): PaginationTableCell {
  const lines: FlowLine[] = Array.from({ length: count }, (_, index) => ({
    from: 100 + index,
    kind: "line",
    group: 99,
    lineIndex: index,
    lineCount: count,
    top: top + index * 24,
    bottom: top + (index + 1) * 24,
    breakBefore: forced && index === 2,
    bounds: () => ({ top: top + index * 24, bottom: top + (index + 1) * 24 }),
  }));
  return {
    from: 10,
    row: 0,
    end: 1,
    node: schema.node("cell"),
    nested: [],
    lines,
  };
}

test("independent rows publish the same heights without locking the measurement DOM", () => {
  const source = cell(0);
  const styles = new Map([["height", "auto"], ["min-height", "0px"]]);
  const table = { computedStyleMap: () => styles } as unknown as HTMLTableElement;
  const freeze = (depth = 0) => {
    const locks: string[] = [];
    const reads: number[] = [];
    const rows = [20, 32.5].map((height, index) => ({
      from: index * 10, node: source.node, height: 0,
      element: {
        getBoundingClientRect: () => {
          expect(locks).toHaveLength(0);
          reads.push(index);
          return { height };
        },
        style: { setProperty: (_name: string, value: string) => locks.push(value) },
        classList: { add() {} },
      } as unknown as HTMLElement,
    }));
    const state = new TableRows({} as LayoutSnapshot, { table, rows, cells: [source] }, depth);
    expect(reads).toEqual([]);
    state.freeze();
    state.freeze();
    expect(reads).toEqual([0, 1]);
    expect(Array.from(state.effects.values(), row => row.height)).toEqual([20, 32.5]);
    return locks;
  };
  const locked = ["20px", "32.5px"];
  expect(freeze()).toEqual([]);
  expect(freeze(1)).toEqual(locked);
  source.end = 2;
  expect(freeze()).toEqual(locked);
  source.end = 1;
  source.nested.push({ node: source.node, pos: 1, container: 1, done: false });
  expect(freeze()).toEqual(locked);
  source.nested = [];
  styles.set("min-height", "120px");
  expect(freeze()).toEqual(locked);
  styles.set("min-height", "auto");
  styles.set("height", "100%");
  expect(freeze()).toEqual(locked);
  styles.clear();
  expect(freeze()).toEqual(locked);
});

test("body and cell cuts agree for matching space including reserved headers", () => {
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 128, stride: 160 };
  for (const availableHeight of [32, 48, 72, 96, 120]) {
    const reserved = geometry.contentHeight - availableHeight;
    for (const count of [2, 3, 4, 5, 6]) {
      for (let room = 0; room < count && room * 24 <= availableHeight; room++) {
        const source = cell(geometry.contentHeight - room * 24, false, count);
        const body = paginateUnits(source.lines, geometry, reserved);
        const [change] = tableBreaks([source], 0, {
          fromPage: 1, pageStart: 0, limit: geometry.contentHeight,
          target: geometry.stride + reserved, forcedTop: Infinity, availableHeight,
        });
        const first = body.decisions?.[0];
        if (first?.kind !== "break") throw Error("Expected a paragraph break");
        const { slot: _slot, ...placement } = first;
        expect(change.decision).toMatchObject(placement);
        expect(body.pages).toBeLessThanOrEqual(count + 1);
      }
    }
  }
});

test("a short cell paragraph moves whole only when it fits below the next header", () => {
  const source = cell(48, false, 3);
  const page = {
    fromPage: 1, pageStart: 0, limit: 96, target: 144,
    forcedTop: Infinity, availableHeight: 72,
  };
  const [whole] = tableBreaks([source], 0, page);
  expect(whole.decision).toMatchObject({
    from: 100, trigger: { from: 102 }, reasons: ["overflow", "short-paragraph"],
  });
  const [split] = tableBreaks([source], 0, { ...page, target: 168, availableHeight: 48 });
  expect(split.decision).toMatchObject({ from: 102, reasons: ["overflow"] });
});

test("a tall final line moves alone when the preceding line cannot travel with it", () => {
  const source = cell(0, false, 4);
  const last = source.lines[3];
  last.bottom = 136;
  last.bounds = () => ({ top: last.top, bottom: last.bottom });
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 100, stride: 124 };
  const plan = paginateUnits(source.lines, geometry, 28);
  expect(plan.pages).toBe(2);
  expect(plan.breaks.map(cut => cut.from)).toEqual([103]);
  const [change] = tableBreaks([source], 0, {
    fromPage: 1, pageStart: 0, limit: 100, target: 152,
    forcedTop: Infinity, availableHeight: 72,
  });
  expect(change.decision).toMatchObject({ from: 103, reasons: ["overflow"] });
});

test("a previous fragment or a forced row boundary cannot be pulled back", () => {
  const source = cell(0, false, 3);
  const page = {
    fromPage: 2, pageStart: 124, limit: 150, target: 248,
    forcedTop: Infinity, availableHeight: 100,
  };
  source.lines[1].bounds = () => ({ top: 124, bottom: 148 });
  source.lines[2].bounds = () => ({ top: 148, bottom: 172 });
  expect(tableBreaks([source], 0, page)[0].line.from).toBe(102);

  const forced = tableBreaks([cell(124)], 0, { ...page, limit: 220, forcedTop: 220 });
  expect(forced[0].decision).toMatchObject({ from: 104, reasons: ["forced-break"] });
});

test("paragraphs and table cells share an inclusive lower edge on every page", () => {
  const geometry = { ...DEFAULT_PAGINATION, contentHeight: 100, stride: 124 };
  for (const pageStart of [0, 124]) {
    const limit = pageStart + geometry.contentHeight;
    const target = pageStart + geometry.stride + 12;
    for (const delta of [-0.25, 0, 1 / 64, 0.25, 0.5, 0.75]) {
      const source = cell(limit - 24 + delta);
      const line = source.lines[0];
      source.lines = [{ ...line, lineCount: 1 }];
      const plan = paginateUnits(source.lines, geometry, 12);
      const changes = tableBreaks([source], 0, {
        fromPage: pageStart / geometry.stride + 1,
        pageStart,
        limit,
        target,
        forcedTop: Infinity,
        availableHeight: 88,
      });
      const expected = delta > 0 ? [target - line.top] : [];
      expect(plan.breaks.map(item => item.height)).toEqual(expected);
      expect(changes.map(item => item.height)).toEqual(expected);
    }
  }
});

test("table widow/orphan decisions distinguish the overflow line from the moved source", () => {
  const page = {
    fromPage: 1,
    pageStart: 0,
    limit: 100,
    target: 124,
    forcedTop: Infinity,
    availableHeight: 100,
  };
  const widow = tableBreaks([cell(0)], 0, page)[0].decision;
  expect(widow).toMatchObject({
    from: 103,
    trigger: { from: 104 },
    reasons: ["overflow", "widow"],
    fromPage: 1,
    toPage: 2,
    container: { from: 10 },
    displacement: 52,
  });
  const orphan = tableBreaks([cell(70)], 0, page)[0].decision;
  expect(orphan).toMatchObject({
    from: 100,
    trigger: { from: 101 },
    reasons: ["overflow", "orphan"],
    displacement: 54,
  });
  const forced = tableBreaks([cell(0, true)], 0, {
    ...page,
    limit: 48,
    forcedTop: 48,
  })[0].decision;
  expect(forced).toMatchObject({
    from: 102,
    reasons: ["forced-break"],
    targetTop: 124,
  });
});

test("margin calibration coalesces presentation while retaining the original planning cause", () => {
  const plan = paginateUnits([
    {
      from: 10,
      to: 20,
      top: 500,
      bottom: 520,
      kind: "block",
      breakBefore: true,
    },
  ]);
  const decision = plan.decisions![0];
  expect(decision).toMatchObject({ reasons: ["forced-break"] });
  const layout: PageLayout = { pages: 2, breaks: [] };
  recordPageBreak(
    layout,
    {
      from: 10,
      to: 20,
      kind: "block",
      top: 500,
      bottom: 520,
      marginTop: 6,
      height: 300,
    },
    {
      ...decision,
      kind: "break",
      placement: "block",
      trigger: { from: 10 },
      reasons: ["forced-break"],
      fromPage: 1,
      toPage: 2,
      beforeTop: 500,
      beforeBottom: 520,
      limit: 900,
      targetTop: 1100,
      displacement: 600,
    },
  );
  recordPageBreak(layout, {
    from: 10,
    to: 20,
    kind: "block",
    top: 1100,
    bottom: 1120,
    marginTop: 306,
    height: 0.01,
  });
  expect(layout.breaks).toHaveLength(1);
  expect(layout.decisions).toHaveLength(1);
  expect(layout.breaks[0].height).toBeCloseTo(300.01);
  expect(layout.decisions![0]).toMatchObject({
    reasons: ["forced-break"],
    displacement: 600,
  });
});

test("nested row refresh reads every height before writing only changed locks", () => {
  const source = cell(0);
  const sizes = [24, 36, 48];
  const order: string[] = [];
  const rows = sizes.map((_, index) => ({
    from: index * 10, node: source.node, height: 0,
    element: {
      getBoundingClientRect() {
        order.push("read " + index);
        return { height: sizes[index] };
      },
      style: { setProperty: () => order.push("write " + index) },
      classList: { add() {} },
    } as unknown as HTMLElement,
  }));
  const state = new TableRows({} as LayoutSnapshot, {
    table: {} as HTMLTableElement, rows, cells: [source],
  }, 1);
  state.freeze();
  order.length = 0;
  sizes[1] = 61.5;
  state.refresh();
  expect(order).toEqual(["read 0", "read 1", "read 2", "write 1"]);
  expect(Array.from(state.effects.values(), row => row.height)).toEqual(sizes);
});
