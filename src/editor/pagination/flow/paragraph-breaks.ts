import type { PaginationBreakReason } from "../../../../shared/section-layout";
import type { LayoutUnit } from "./page-planner";

// Table rows can grow between cuts. Ordinary flow stays in source coordinates.
type Line = LayoutUnit & { bounds?(): Pick<LayoutUnit, "top" | "bottom"> };

/** Select the lines that can travel together within one page's usable height. */
export class ParagraphBreaks {
  constructor(readonly availableHeight: number) {}

  fits(top: number, bottom: number) {
    const height = bottom - top;
    if (height <= this.availableHeight) return true;
    // Subtracting two fractional coordinates can add a floating-point step
    // (190.4 - 90.3 is 100.10000000000001). Bound that error at their scale.
    const roundoff = Number.EPSILON * Math.max(Math.abs(top), Math.abs(bottom));
    return height - this.availableHeight <= roundoff;
  }

  /** Headings and paragraph cuts must agree on the minimum opening. */
  openingEnd(lines: readonly Line[], start: number, pageStart = -Infinity): number {
    const first = lines[start];
    if (first.lineIndex !== 0 || (first.lineCount ?? 0) < 2) return start;

    const top = first.bounds?.().top ?? first.top;
    if (top < pageStart) return start;

    const third = lines[start + 2];
    if (
      first.lineCount === 3 &&
      third?.lineIndex === 2 &&
      third.group === first.group &&
      this.fits(top, third.bounds?.().bottom ?? third.bottom)
    )
      return start + 2;

    const second = lines[start + 1];
    if (
      second?.lineIndex === 1 &&
      second.group === first.group &&
      this.fits(top, second.bounds?.().bottom ?? second.bottom)
    )
      return start + 1;
    return start;
  }

  cut(
    lines: readonly Line[],
    index: number,
    pageStart: number,
    reasons: PaginationBreakReason[],
  ): number {
    const line = lines[index];
    const { lineIndex, lineCount } = line;
    if (!lineIndex || !lineCount || line.breakBefore || reasons.includes("forced-break"))
      return index;

    if (lineCount >= 4 && lineIndex === lineCount - 1) {
      const previous = lines[index - 1];
      if (!previous || previous.group !== line.group) return index;
      const top = previous.bounds?.().top ?? previous.top;
      if (top < pageStart || !this.fits(top, line.bounds?.().bottom ?? line.bottom))
        return index;
      reasons.push("widow");
      return index - 1;
    }

    if (lineIndex > 1 && lineCount > 3) return index;
    const start = index - lineIndex;
    const first = lines[start];
    if (!first || first.group !== line.group) return index;
    const end = this.openingEnd(lines, start, pageStart);
    if (index > end) return index;
    reasons.push(end === start + lineCount - 1 ? "short-paragraph" : "orphan");
    return start;
  }
}
