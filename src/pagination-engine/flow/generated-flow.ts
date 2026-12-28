import {
  editorNonContentSelector,
  paginationSpacer,
} from "../presentation/decorations";
import {
  TextLines,
  textPoint,
  textPointRect,
  type FlowTextRun,
  type FlowAtom,
} from "./text-lines";
import type { LayoutSnapshot } from "../measurement/layout-snapshot";
import type { LayoutUnit } from "./page-planner";

/** Offsets count source text and inline atoms, excluding inserted page gaps. */
class GeneratedText {
  readonly runs: FlowTextRun[] = [];
  readonly atoms: FlowAtom[] = [];
  readonly emptyFrom = 0;
  private offset = 0;

  constructor(readonly element: HTMLElement) {
    for (const child of element.childNodes) this.visit(child);
  }

  anchor(from: number) {
    return textPointRect(textPoint(this.runs, from)) ?? this.atom(from)?.getBoundingClientRect();
  }

  insertSpacer(offset: number, height: number) {
    const point = textPoint(this.runs, offset);
    const spacer = paginationSpacer(height);
    if (point) {
      point.node.splitText(point.offset).before(spacer);
      return;
    }
    const atom = this.atom(offset);
    if (!atom)
      throw Error(
        `Generated text offset ${offset} is unavailable in ${this.element.dataset.sectionCompositionBlock}`,
      );
    atom.before(spacer);
  }

  private atom(from: number) {
    return this.atoms.find((item) => item.from === from)?.element;
  }

  private visit(node: Node) {
    if (node instanceof Text) {
      if (node.length) this.runs.push({ from: this.offset, node });
      this.offset += node.length;
      return;
    }
    if (!(node instanceof HTMLElement) || node.matches(editorNonContentSelector)) return;
    const { display } = getComputedStyle(node);
    if (display === "none") return;
    if (node.matches("br,img,hr,.katex") || display === "inline-block" || display === "inline-flex") {
      this.atoms.push({
        from: this.offset++,
        element: node,
        hardBreak: node.tagName === "BR",
      });
      return;
    }
    for (const child of node.childNodes) this.visit(child);
  }
}

/** Generated blocks use the same measured lines and planner, with slot-local offsets. */
export class GeneratedFlow {
  constructor(
    private readonly snapshot: LayoutSnapshot,
    private readonly checkpoint: () => Promise<void>,
  ) {}

  static insertSpacer(element: HTMLElement, offset: number, height: number) {
    new GeneratedText(element).insertSpacer(offset, height);
  }

  async collect(side: "before" | "after"): Promise<LayoutUnit[]> {
    const units: LayoutUnit[] = [];
    let group = 0;
    for (const [slot, element] of this.snapshot.generated) {
      // Both passes must assign the same negative group to any given slot.
      group--;
      const position = element.compareDocumentPosition(this.snapshot.root);
      const before = Boolean(position & Node.DOCUMENT_POSITION_FOLLOWING);
      if (before !== (side === "before")) continue;

      const box = element.getBoundingClientRect();
      if (element.matches("table,img,hr")) {
        units.push({
          from: 0,
          slot,
          kind: "block",
          top: box.top - this.snapshot.origin,
          bottom: box.bottom - this.snapshot.origin,
        });
        continue;
      }

      const source = new GeneratedText(element);
      const computed = getComputedStyle(element);
      const lines = await new TextLines(source, this.checkpoint).measure();
      for (const [index, line] of lines.entries()) {
        const rect = source.anchor(line.from) ?? box;
        units.push({
          from: 0,
          slot,
          offset: line.from,
          kind: "line",
          top: rect.top - this.snapshot.origin + line.top,
          bottom: rect.top - this.snapshot.origin + line.bottom,
          group,
          lineIndex: index,
          lineCount: lines.length,
          keepWithNext: /^H[1-6]$/.test(element.tagName),
          breakBefore: index === 0 && TextLines.breaksBefore(computed),
          anchor: index === 0 ? {
            from: 0,
            to: 0,
            top: box.top - this.snapshot.origin,
            marginTop: parseFloat(computed.marginTop) || 0,
            offset: undefined,
          } : undefined,
        });
      }
    }
    return units;
  }
}
