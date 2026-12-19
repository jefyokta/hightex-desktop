import { DEFAULT_PAGINATION, type PaginationGeometry } from "../options";
import { ParagraphBreaks } from "./paragraph-breaks";
import type {
  PaginationBreakGeometry,
  PaginationBreakReason,
  SectionContentIssue,
  SectionLayoutEffects,
} from "../../../../shared/section-layout";
// Default geometry retained for callers displaying the standard A4 layout.
export const EDITOR_PAGE = {
  width: DEFAULT_PAGINATION.width,
  height: DEFAULT_PAGINATION.height,
  margin: DEFAULT_PAGINATION.margins.top,
  gap: DEFAULT_PAGINATION.gap,
};

export interface LayoutUnit {
  from: number;
  to?: number;
  top: number;
  bottom: number;
  kind: "line" | "block";
  /** Generated template identity; never a ProseMirror position in published effects. */
  slot?: string;
  offset?: number;
  marginTop?: number;
  breakBefore?: boolean;
  keepWithNext?: boolean;
  group?: number;
  lineIndex?: number;
  lineCount?: number;
  anchor?: {
    from: number;
    to: number;
    top: number;
    marginTop: number;
    offset?: number;
  };
}

interface PageBreak extends LayoutUnit {
  // Desired displacement during planning; the measured block margin is
  // calibrated before the final layout is passed to the live decorations.
  height: number;
}

export interface PageLayout {
  anchors?: NonNullable<SectionLayoutEffects["anchors"]>[number][];
  breaks: PageBreak[];
  pages: number;
  rows?: { from: number; to: number; height: number }[];
  scales?: { from: number; to: number; scale: number }[];
  furniture?: { top: number; left: number; width: number; html: string }[];
  error?: boolean;
  /** Decision history is independent of calibrated/merged presentation effects. */
  decisions?: LayoutDecision[];
  generated?: NonNullable<SectionLayoutEffects["generated"]>[number][];
  issues?: (Pick<SectionContentIssue, "kind" | "key" | "message"> & {
    from: number;
    to: number;
  })[];
}

interface DecisionRange {
  from: number;
  to?: number;
}
export type LayoutDecision = DecisionRange &
  (
    | (PaginationBreakGeometry & {
        kind: "break";
        placement: "line" | "block";
        reasons: PaginationBreakReason[];
        trigger: DecisionRange;
        container?: DecisionRange;
        slot?: string;
      })
    | { kind: "fit"; scale: number; availableHeight: number }
    | {
        kind: "table-continuation";
        page: number;
        x: number;
        y: number;
        width: number;
        height: number;
      }
  );
export type LayoutBreakDecision = Extract<LayoutDecision, { kind: "break" }>;

/** Several container passes may move one block; replay one final margin effect. */
export function recordPageBreak(
  layout: PageLayout,
  item: PageBreak,
  decision?: LayoutBreakDecision,
) {
  if (decision) (layout.decisions ??= []).push(decision);
  const previous =
    item.kind === "block" &&
    layout.breaks.find(
      (cut) =>
        cut.kind === "block" && cut.from === item.from && cut.to === item.to,
    );
  if (previous)
    previous.height =
      (item.marginTop ?? 0) + item.height - (previous.marginTop ?? 0);
  else layout.breaks.push(item);
}

/** Each run owns its cursor. Source units stay unchanged, even when a break moves back. */
export class PagePlanner {
  private page: number;
  private sourceStart: number;
  private readonly paragraphs: ParagraphBreaks;
  private readonly breaks: PageBreak[] = [];
  private readonly decisions: LayoutBreakDecision[] = [];

  constructor(
    private readonly units: readonly LayoutUnit[],
    private readonly geometry: PaginationGeometry,
    private readonly reservedTop: number,
    private readonly cachedParagraphs?: ReadonlySet<number>,
  ) {
    this.page = Math.max(0, Math.floor((units[0]?.top ?? 0) / geometry.stride));
    this.sourceStart = this.page * geometry.stride + reservedTop;
    this.paragraphs = new ParagraphBreaks(geometry.contentHeight - reservedTop);
  }

  private get shift() {
    return this.page * this.geometry.stride + this.reservedTop - this.sourceStart;
  }

  plan(): PageLayout {
    let index = 0;
    let steps = 0;
    const budget = this.units.length * 3 + 32;
    while (index < this.units.length) {
      if (++steps > budget) throw Error("Paragraph pagination did not converge");
      index = this.place(index);
    }
    return {
      breaks: this.breaks,
      pages: this.page + 1,
      ...(this.decisions.length ? { decisions: this.decisions } : {}),
    };
  }

  private place(index: number): number {
    const unit = this.units[index];
    const { top, bottom } = unit;
    if (
      !Number.isFinite(top) ||
      !Number.isFinite(bottom) ||
      bottom < top ||
      bottom - top > this.paragraphs.availableHeight + 1
    ) {
      throw RangeError("An editor content unit cannot fit a page");
    }

    const limit = this.page * this.geometry.stride + this.geometry.contentHeight;
    const forced = unit.breakBefore && top > this.sourceStart + 0.5;
    const end = unit.keepWithNext ? this.groupEnd(index) : unit;
    // Moving a full-height unit already at the start would only add a blank page.
    if (!forced && (this.fitsHere(end.bottom, limit) || top <= this.sourceStart))
      return this.advance(index, limit);

    const reasons: PaginationBreakReason[] = [forced ? "forced-break" : "overflow"];
    const trigger = forced || end.bottom === bottom ? unit : end;
    if (trigger !== unit) reasons.push("keep-with-next");

    const cut = this.paragraphs.cut(this.units, index, this.sourceStart, reasons);
    const target = (this.page + 1) * this.geometry.stride + this.reservedTop;
    const beforeTop = this.units[cut].top + this.shift;
    // A natural gap can already span the next page. Revisit the moved unit there.
    if (beforeTop >= target) {
      const next = Math.max(this.page + 1, Math.floor(beforeTop / this.geometry.stride));
      this.sourceStart += (next - this.page) * this.geometry.stride;
      this.page = next;
      return cut;
    }

    this.move(cut, trigger, reasons, limit, target);
    return cut + 1;
  }

  // Compare the same source span as the paragraph rules. Adding a large page
  // offset to both edges can make an exact fit overflow after a move.
  private fitsHere(bottom: number, limit: number) {
    return this.breaks.length === 0
      ? bottom <= limit
      : this.paragraphs.fits(this.sourceStart, bottom);
  }

  /** A cached paragraph still needs a new fit decision at its current position. */
  private advance(index: number, limit: number) {
    const first = this.units[index];
    if (
      first.lineIndex !== 0 || first.group === undefined || !first.lineCount ||
      !this.cachedParagraphs?.has(first.group)
    ) return index + 1;

    const next = index + first.lineCount;
    const last = this.units[next - 1];
    if (last?.group !== first.group || !this.paragraphs.fits(first.top, last.bottom))
      return index + 1;
    return this.fitsHere(last.bottom, limit) ? next : index + 1;
  }

  /** Keep headings with the same paragraph opening the split policy will require. */
  private groupEnd(index: number): LayoutUnit {
    const { units } = this;
    let last = index;
    while (last + 1 < units.length && units[last].keepWithNext) last++;

    const end = units[this.paragraphs.openingEnd(units, last)];
    return this.paragraphs.fits(units[index].top, end.bottom) ? end : units[index];
  }

  private move(
    index: number,
    trigger: LayoutUnit,
    reasons: PaginationBreakReason[],
    limit: number,
    targetTop: number,
  ) {
    const unit = this.units[index];
    const anchor = unit.lineIndex === 0 ? unit.anchor : undefined;
    const beforeTop = unit.top + this.shift;
    const height = targetTop - beforeTop;
    this.decisions.push({
      kind: "break",
      placement: anchor ? "block" : unit.kind,
      slot: unit.slot,
      from: anchor?.from ?? unit.from,
      to: anchor?.to ?? unit.to,
      trigger: { from: trigger.from, to: trigger.to },
      reasons,
      fromPage: this.page + 1,
      toPage: this.page + 2,
      beforeTop,
      beforeBottom: unit.bottom + this.shift,
      limit,
      targetTop,
      displacement: height,
    });
    this.breaks.push(
      anchor
        ? { ...unit, ...anchor, top: unit.top, kind: "block", height }
        : { ...unit, height },
    );
    this.sourceStart = unit.top;
    this.page++;
  }
}

export function paginateUnits(
  units: readonly LayoutUnit[],
  geometry: PaginationGeometry = DEFAULT_PAGINATION,
  reservedTop = 0,
): PageLayout {
  return new PagePlanner(units, geometry, reservedTop).plan();
}
