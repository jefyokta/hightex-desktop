import type { Node as ModelNode } from "@tiptap/pm/model";
import type { LayoutSnapshot } from "../measurement/layout-snapshot";
import { paginationNode } from "../measurement/node-layout";
import type { FlowCache } from "./flow-cache";
import type { LayoutUnit } from "./page-planner";
import { TextLines, type FlowAtom } from "./text-lines";

export { FlowCache, type FurnitureMeasurement } from "./flow-cache";

export interface FlowLine extends LayoutUnit {
  bounds(): { top: number; bottom: number };
}

/** Bounds stay live for table rows. Only plain units leave the measurement pass. */
export class TextFlow {
  readonly cachedParagraphs = new Set<number>();

  constructor(
    private readonly snapshot: LayoutSnapshot,
    private readonly cache: FlowCache,
    private readonly checkpoint: () => Promise<void>,
  ) {}

  static units(lines: readonly FlowLine[], keepWithNext = false): LayoutUnit[] {
    return lines.map((line) => {
      const unit = TextFlow.unit(line);
      if (keepWithNext) unit.keepWithNext = true;
      return unit;
    });
  }

  static unit({ bounds: _bounds, ...unit }: FlowLine): LayoutUnit {
    return unit;
  }

  anchor(node: ModelNode, pos: number) {
    const element = this.snapshot.elements.get(pos)!;
    return {
      from: pos,
      to: pos + node.nodeSize,
      top: element.getBoundingClientRect().top - this.snapshot.origin,
      marginTop: parseFloat(getComputedStyle(element).marginTop) || 0,
    };
  }

  block(node: ModelNode, pos: number): FlowLine {
    const element = this.snapshot.elements.get(pos)!;
    const bounds = () => {
      const rect = element.getBoundingClientRect();
      return {
        top: rect.top - this.snapshot.origin,
        bottom: rect.bottom - this.snapshot.origin,
      };
    };
    return {
      from: pos,
      to: pos + node.nodeSize,
      ...bounds(),
      kind: "block",
      breakBefore: node.type.name === "horizontalRule",
      marginTop: parseFloat(getComputedStyle(element).marginTop) || 0,
      bounds,
    };
  }

  async paragraph(
    node: ModelNode,
    pos: number,
    mode: "body" | "live" = "live",
  ): Promise<FlowLine[]> {
    const { snapshot } = this;
    const element = snapshot.elements.get(pos);
    if (!element) return [];

    const computed = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const child = node.firstChild;
    const plain =
      mode === "body" &&
      node.type.name === "paragraph" &&
      node.childCount === 1 &&
      child?.isText === true &&
      !child.marks.length &&
      element.childElementCount === 0;
    const style = TextFlow.lineStyleKey(computed, plain ? box.height : undefined);
    const cached = this.cache.get(node, box.width, style);
    const metrics = cached ?? (await this.measure(node, pos, element, plain));
    if (!cached) this.cache.set(node, box.width, style, metrics);

    const lines = metrics.map<FlowLine>((metric, index) => {
      const from = pos + metric.from;
      const bounds = (anchorTop?: number) => {
        const top = anchorTop ??
          snapshot.charRect(from)?.top ??
          snapshot.elements.get(from)?.getBoundingClientRect().top ??
          element.getBoundingClientRect().top;
        return {
          top: top - snapshot.origin + metric.top,
          bottom: top - snapshot.origin + metric.bottom,
        };
      };
      // A preceding edit can move the whole paragraph. Rebase to the new box
      // while keeping the exact character-relative arithmetic of a fresh pass.
      const offset = cached && plain ? metric.anchorOffset : undefined;
      return {
        from,
        ...bounds(offset === undefined ? undefined : box.top + offset),
        kind: "line",
        breakBefore: index === 0 && TextLines.breaksBefore(computed),
        group: pos,
        lineIndex: index,
        lineCount: metrics.length,
        anchor: index === 0 ? this.anchor(node, pos) : undefined,
        bounds,
      };
    });
    if (cached && plain && lines.length > 1) {
      const first = lines[0];
      const last = lines[lines.length - 1];
      const contained = lines.every(line =>
        line.top >= first.top && line.bottom >= line.top &&
        line.bottom <= last.bottom && Number.isFinite(line.bottom),
      );
      if (contained) this.cachedParagraphs.add(pos);
    }
    return lines;
  }

  /** Containers preserve model nesting and leave deferred tables to their own pass. */
  async collect(node: ModelNode, pos: number): Promise<FlowLine[]> {
    const { snapshot } = this;
    if (snapshot.completedTables.has(pos)) return [];
    if (node.isTextblock) return this.paragraph(node, pos);

    const lines: FlowLine[] = [];
    let childPos = pos + 1;
    for (const child of node.content.content) {
      const from = childPos;
      childPos += child.nodeSize;
      if (snapshot.completedTables.has(from)) continue;

      const target = paginationNode(child, from);
      if (child.isTextblock || !target || target.kind === "image-figure") {
        const children = await this.collect(child, from);
        if (from === pos + 1 && node.type.name === "listItem" && children.length && snapshot.elements.has(pos))
          children[0].anchor = this.anchor(node, pos);
        lines.push(...children);
      } else if (snapshot.elements.has(from)) {
        lines.push(this.block(child, from));
      }
      await this.checkpoint();
    }

    if (node.type.name === "imageFigure" && lines[0]?.kind === "block") {
      lines[0].keepWithNext = true;
      lines[0].lineIndex = 0;
      lines[0].anchor = this.anchor(node, pos);
    }
    return lines;
  }

  private static lineStyleKey(style: CSSStyleDeclaration, blockHeight?: number) {
    // The font shorthand can be empty when the paragraph uses OpenType features.
    return JSON.stringify([
      blockHeight,
      style.fontFamily,
      style.fontSize,
      style.fontWeight,
      style.fontStyle,
      style.fontStretch,
      style.fontVariant,
      style.fontKerning,
      style.fontFeatureSettings,
      style.fontVariationSettings,
      style.fontOpticalSizing,
      style.lineHeight,
      style.letterSpacing,
      style.wordSpacing,
      style.tabSize,
      style.textTransform,
      style.textIndent,
      style.textAlign,
      style.direction,
      style.whiteSpace,
      style.textWrap,
      style.wordBreak,
      style.overflowWrap,
      style.hyphens,
      style.padding,
      style.borderWidth,
      style.breakBefore,
    ]);
  }

  private async measure(
    node: ModelNode,
    pos: number,
    element: HTMLElement,
    trackBlockOffset: boolean,
  ) {
    const { snapshot } = this;

    const atoms: FlowAtom[] = [];
    node.descendants((child, offset) => {
      if (!child.isAtom || child.isText) return !child.isText;
      const from = pos + 1 + offset;
      const element = snapshot.elements.get(from);
      if (element) atoms.push({ from, element, hardBreak: child.type.name === "hardBreak" });
      return false;
    });
    const lines = await new TextLines(
      {
        element,
        trackBlockOffset,
        runs: snapshot.textRuns(pos + 1, pos + node.nodeSize - 1),
        atoms,
        emptyFrom: pos + 1,
        anchor: (from) => snapshot.charRect(from) ?? snapshot.elements.get(from)?.getBoundingClientRect(),
      },
      this.checkpoint,
    ).measure();
    return lines.map((line) => ({ ...line, from: line.from - pos }));
  }
}
