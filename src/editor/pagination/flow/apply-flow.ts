import {
  PagePlanner,
  recordPageBreak,
  type LayoutBreakDecision,
  type LayoutUnit,
  type PageLayout,
} from "./page-planner";
import type { LayoutSnapshot } from "../measurement/layout-snapshot";
import { calibratePageMargin } from "../measurement/block-margin";
import { PaginationLayoutError } from "@/exception/pagination-layout-error";
import { GeneratedFlow } from "./generated-flow";
import { TextFlow, type FlowCache } from "./text-flow";

/** One measurement pass, including table openings and their reserved header space. */
export class FlowLayout {
  readonly layout: PageLayout = {
    breaks: [],
    pages: 1,
    rows: [],
    scales: [],
    furniture: [],
  };
  readonly text: TextFlow;

  constructor(
    readonly snapshot: LayoutSnapshot,
    readonly cache: FlowCache,
    readonly checkpoint: () => Promise<void>,
  ) {
    this.text = new TextFlow(snapshot, cache, checkpoint);
  }

  async apply(units: readonly LayoutUnit[], reservedTop = 0) {
    if (!units.length) return;
    const result = this.plan(units, reservedTop);
    for (const [index, item] of result.breaks.entries()) {
      if (item.slot) {
        const movement = result.decisions?.[index];
        if (!movement || movement.kind !== "break")
          throw Error("Missing generated block decision");
        this.applyGenerated(item.slot, item.offset, item.height, movement);
        continue;
      }
      if (item.kind === "block")
        Object.assign(item, this.snapshot.margin(item.from, item.height));
      else this.snapshot.spacer(item.from, item.height);
      recordPageBreak(this.layout, item);
    }
    (this.layout.decisions ??= []).push(
      ...(result.decisions ?? []).filter((item) => item.kind !== "break" || !item.slot),
    );
    this.layout.pages = Math.max(this.layout.pages, result.pages);
    await this.checkpoint();
  }

  private plan(units: readonly LayoutUnit[], reservedTop: number) {
    try {
      return new PagePlanner(
        units, this.snapshot.geometry, reservedTop, this.text.cachedParagraphs,
      ).plan();
    } catch (error) {
      throw new PaginationLayoutError(error, {
        from: units.reduce((from, unit) => Math.min(from, unit.from), units[0].from),
        to: units.reduce((to, unit) => Math.max(to, unit.to ?? unit.from), units[0].from),
      });
    }
  }

  private applyGenerated(
    slot: string,
    offset: number | undefined,
    height: number,
    movement: LayoutBreakDecision,
  ) {
    const block = this.snapshot.generated.get(slot)!;
    const calibrated = offset === undefined
      ? calibratePageMargin(block, height)
      : { height, marginTop: 0 };
    if (offset !== undefined) GeneratedFlow.insertSpacer(block, offset, height);
    (this.layout.generated ??= []).push({
      slot,
      offset,
      ...calibrated,
      reasons: [...movement.reasons],
      movement: {
        fromPage: movement.fromPage,
        toPage: movement.toPage,
        beforeTop: movement.beforeTop,
        beforeBottom: movement.beforeBottom,
        limit: movement.limit,
        targetTop: movement.targetTop,
        displacement: movement.displacement,
      },
    });
  }
}
