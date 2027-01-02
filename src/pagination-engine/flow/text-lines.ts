import { visualLineEnd } from "./visual-line";

export interface FlowTextRun {
  from: number;
  node: Text;
}
export interface FlowAtom {
  from: number;
  element: HTMLElement;
  hardBreak?: boolean;
}
export interface LineMetric {
  from: number;
  top: number;
  bottom: number;
  anchorOffset?: number;
}

export function textPoint(runs: readonly FlowTextRun[], from: number) {
  let low = 0,
    high = runs.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1,
      run = runs[middle];
    if (from < run.from) high = middle - 1;
    else if (from >= run.from + run.node.length) low = middle + 1;
    else return { node: run.node, offset: from - run.from, index: middle };
  }
  return null;
}

export function textPointRect(point: { node: Text; offset: number } | null) {
  if (!point) return null;
  const range = point.node.ownerDocument.createRange();
  range.setStart(point.node, point.offset);
  range.setEnd(point.node, point.offset + 1);
  return range.getBoundingClientRect();
}

interface LineSource {
  element: HTMLElement;
  runs: Iterable<FlowTextRun>;
  atoms: Iterable<FlowAtom>;
  emptyFrom: number;
  trackBlockOffset?: boolean;
  anchor(from: number): DOMRect | undefined | null;
}

/** Authored text and generated slots use the same browser ink and line spacing. */
export class TextLines {
  private readonly lineHeight: number;

  constructor(
    private readonly source: LineSource,
    private readonly checkpoint: () => Promise<void>,
  ) {
    this.lineHeight = parseFloat(getComputedStyle(source.element).lineHeight) || 24;
  }

  static breaksBefore(style: CSSStyleDeclaration) {
    return ["page", "always", "left", "right"].includes(style.breakBefore);
  }

  async measure(): Promise<LineMetric[]> {
    const box = this.source.element.getBoundingClientRect();
    const tokens: LineMetric[] = [];
    for (const run of this.source.runs) {
      let cursor = 0;
      const range = run.node.ownerDocument.createRange();
      const at = (offset: number) => {
        range.setStart(run.node, offset);
        range.setEnd(run.node, offset + 1);
        return range.getBoundingClientRect();
      };
      while (cursor < run.node.length) {
        const first = at(cursor);
        if (first.height)
          tokens.push({ from: run.from + cursor, top: first.top, bottom: first.bottom });
        cursor = visualLineEnd(cursor, run.node.length, at, first, this.lineHeight);
        await this.checkpoint();
      }
    }

    for (const atom of this.source.atoms) tokens.push(this.atomBounds(atom));
    if (!tokens.length)
      tokens.push({ from: this.source.emptyFrom, top: box.top, bottom: box.bottom });
    return this.relativeMetrics(this.groupLines(tokens), box);
  }

  private atomBounds({ from, element, hardBreak }: FlowAtom): LineMetric {
    const rect = element.getBoundingClientRect();
    if (hardBreak) {
      return {
        from,
        top: rect.top,
        bottom: rect.height ? rect.bottom : rect.top + this.lineHeight,
      };
    }

    // Fractions and summation limits can extend beyond a one-em wrapper.
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element.querySelector(".katex-html") ?? element);
    const ink = range.getBoundingClientRect();
    return {
      from,
      top: ink.height ? Math.min(rect.top, ink.top) : rect.top,
      bottom: ink.height ? Math.max(rect.bottom, ink.bottom) : rect.bottom,
    };
  }

  private groupLines(tokens: LineMetric[]) {
    tokens.sort((a, b) => a.top - b.top || a.from - b.from);
    const groups: LineMetric[] = [];
    for (const token of tokens) {
      const previous = groups[groups.length - 1];
      if (previous) {
        const overlap = Math.min(previous.bottom, token.bottom) - Math.max(previous.top, token.top);
        const shorter = Math.min(previous.bottom - previous.top, token.bottom - token.top);
        if (overlap > shorter * 0.3) {
          previous.from = Math.min(previous.from, token.from);
          previous.top = Math.min(previous.top, token.top);
          previous.bottom = Math.max(previous.bottom, token.bottom);
          continue;
        }
      }
      groups.push(token);
    }
    return groups;
  }

  private relativeMetrics(groups: LineMetric[], box: DOMRect): LineMetric[] {
    const style = getComputedStyle(this.source.element);
    const innerTop = box.top + (parseFloat(style.paddingTop) || 0);
    const innerBottom = box.bottom - (parseFloat(style.paddingBottom) || 0);
    return groups.map((group, index) => {
      const anchor = this.source.anchor(group.from) ?? box;
      const top = index === 0
        ? Math.min(innerTop, group.top)
        : Math.min(group.top, (groups[index - 1].bottom + group.top) / 2);
      const bottom = index === groups.length - 1
        ? Math.max(group.bottom, innerBottom)
        : Math.max(group.bottom, (group.bottom + groups[index + 1].top) / 2);
      return {
        from: group.from,
        top: top - anchor.top,
        bottom: bottom - anchor.top,
        ...(this.source.trackBlockOffset && { anchorOffset: anchor.top - box.top }),
      };
    });
  }
}
