import type { Node as ModelNode } from "@tiptap/pm/model";
import type { PageLayout } from "../flow/page-planner";
import type { FlowLayout } from "../flow/apply-flow";
import { paginationNode } from "./node-layout";

interface Boundary {
  pos: number;
  end: number;
  pages: number;
  breaks: number;
  rows: number;
  furniture: number;
  decisions: number;
  issues: number;
  bottom: number;
}

interface Block {
  node: ModelNode;
  pos: number;
  html: string;
  top: number;
  height: number;
  width: number;
}

export interface PrefixPass {
  previous?: TablePrefix;
  candidate?: TablePrefix;
}

/** One settled chapter. Positions are reusable only up to the first changed sibling.
 * Keep no DOM references and no copies of the plan per table. */
export class TablePrefix {
  private readonly boundaries: Boundary[] = [];
  private readonly locked = new Set<number>();
  private readonly fits: number;
  private stopped = false;

  private constructor(
    private readonly blocks: Block[],
    private readonly plan: PageLayout,
  ) {
    this.fits = plan.decisions?.length ?? 0;
  }

  static start({ snapshot, layout }: FlowLayout) {
    const { model, elements } = snapshot;
    if (
      !model.content.content.some(
        (node) => paginationNode(node, 0)?.kind === "table",
      )
    )
      return;
    const blocks: Block[] = [];
    let budget = 2 * 1024 * 1024;
    let pos = 0;
    for (const node of model.content.content) {
      const element = elements.get(pos);
      if (!element) break;
      const { top, height, width } = element.getBoundingClientRect();
      // Resource bytes already belong to the compiler context. Avoid retaining
      // base64 URLs in the comparison of rendered captions and inline content.
      let copy = element;
      if (element.matches("img") || element.querySelector("img")) {
        copy = element.cloneNode(true) as HTMLElement;
        if (copy.matches("img")) copy.removeAttribute("src");
        copy
          .querySelectorAll("img")
          .forEach((image) => image.removeAttribute("src"));
      }
      const html = copy.outerHTML;
      budget -= html.length;
      if (budget < 0) break;
      blocks.push({ node, pos, html, top, height, width });
      pos += node.nodeSize;
    }
    return new TablePrefix(blocks, layout);
  }

  record(flow: FlowLayout, pos: number, end: number) {
    const { layout, snapshot } = flow;
    const last = this.boundaries[this.boundaries.length - 1];
    // An extra fit inside a cell can override an earlier scale. Such a table
    // and everything downstream must run through the ordinary measuring path.
    if (this.stopped) return;
    if (
      layout.generated?.length ||
      layout.decisions
        ?.slice(last?.decisions ?? this.fits)
        .some((d) => d.kind === "fit")
    ) {
      this.stopped = true;
      return;
    }
    const rows = layout.rows ?? [];
    for (let i = last?.rows ?? 0; i < rows.length; i++) {
      const from = rows[i].from;
      if (
        snapshot.elements.get(from)?.classList.contains("editor-pagination-row")
      )
        this.locked.add(from);
    }
    this.boundaries.push({
      pos,
      end,
      pages: layout.pages,
      breaks: layout.breaks.length,
      rows: rows.length,
      furniture: layout.furniture?.length ?? 0,
      decisions: layout.decisions?.length ?? 0,
      issues: layout.issues?.length ?? 0,
      bottom: snapshot.elements.get(pos)!.getBoundingClientRect().bottom,
    });
  }

  /** Replay calibrated effects in one write batch, then verify table positions
   * before measuring any new lines. A mismatch requires a clean snapshot. */
  resume(flow: FlowLayout, previous: TablePrefix): number | null {
    let end = 0;
    for (const [index, block] of this.blocks.entries()) {
      const old = previous.blocks[index];
      if (
        !old ||
        old.pos !== block.pos ||
        !old.node.eq(block.node) ||
        old.html !== block.html ||
        old.width !== block.width ||
        old.top !== block.top ||
        old.height !== block.height
      )
        break;
      end = block.pos + block.node.nodeSize;
    }
    const { snapshot, layout } = flow;
    const plan = previous.plan;
    const points = previous.boundaries.filter((point) => point.end <= end);
    const last = points[points.length - 1];
    if (!last) return 0;
    layout.pages = last.pages;
    layout.rows = plan.rows!.slice(0, last.rows);
    layout.breaks = plan.breaks.slice(0, last.breaks);
    layout.furniture = plan.furniture!.slice(0, last.furniture);
    const decisions = (plan.decisions ?? []).slice(
      previous.fits,
      last.decisions,
    );
    if (decisions.length)
      layout.decisions = (layout.decisions ?? []).concat(decisions);
    if (last.issues) layout.issues = plan.issues!.slice(0, last.issues);
    for (const cut of layout.breaks) {
      if (cut.kind === "line") snapshot.spacer(cut.from, cut.height);
      else {
        const element = snapshot.elements.get(cut.from)!;
        element.style.setProperty(
          "--editor-original-margin",
          (cut.marginTop ?? 0) + "px",
        );
        element.style.setProperty("--editor-break-height", cut.height + "px");
        element.classList.add("editor-pagination-block");
      }
    }
    for (const row of layout.rows) {
      if (!previous.locked.has(row.from)) continue;
      this.locked.add(row.from);
      const element = snapshot.elements.get(row.from)!;
      element.style.setProperty("--editor-row-height", row.height + "px");
      element.classList.add("editor-pagination-row");
    }
    for (const point of points) {
      const element = snapshot.elements.get(point.pos)!;
      if (element.getBoundingClientRect().bottom !== point.bottom) return null;
      this.boundaries.push({
        ...point,
        decisions: point.decisions - previous.fits + this.fits,
      });
    }
    return last.end;
  }
}
