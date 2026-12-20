import type { EditorView } from "@tiptap/pm/view";
import type { Node as ModelNode } from "@tiptap/pm/model";
import { TextFlow, type FlowCache } from "../flow/text-flow";
import { type LayoutUnit, type PageLayout } from "../flow/page-planner";
import { layoutCheckpoint } from "@/document-engine/layout/checkpoint";
import { LayoutSnapshot } from "./layout-snapshot";
import { paginateTable } from "../tables/paginate-table";
import { fitAtomicContent } from "./fit-content";
import { DEFAULT_PAGINATION, type PaginationGeometry } from "../options";
import { paginationNode } from "./node-layout";
import type { SectionComposition } from "@/document-engine/composition/section-composition";
import { FlowLayout } from "../flow/apply-flow";
import { GeneratedFlow } from "../flow/generated-flow";
import { PaginationLayoutError } from "@/exception/pagination-layout-error";

/** A bounded, cancellable layout pass over a snapshot of one editor document. */
export async function measureEditor(
  view: EditorView,
  cache: FlowCache,
  signal: AbortSignal,
  geometry: PaginationGeometry = DEFAULT_PAGINATION,
  composition?: SectionComposition,
): Promise<PageLayout | null> {
  if (!view.dom.isConnected || !view.dom.getBoundingClientRect().width)
    return null;
  const snapshot = new LayoutSnapshot(view, geometry, composition);
  try {
    const flow = new FlowLayout(snapshot, cache, layoutCheckpoint(signal));
    return await new ChapterFlow(flow, signal).measure(composition?.definition.headingAnchor);
  } finally {
    snapshot.destroy();
  }
}

interface PositionedNode {
  node: ModelNode;
  pos: number;
}

/** Keep preceding content with the next table opening, then resume below the grid. */
class ChapterFlow {
  private pending: LayoutUnit[] = [];

  constructor(
    private readonly flow: FlowLayout,
    private readonly signal: AbortSignal,
  ) {}

  async measure(headingAnchor?: string): Promise<PageLayout> {
    const { snapshot, layout, checkpoint } = this.flow;
    const { model } = snapshot;
    const first = model.firstChild;
    if (headingAnchor && first?.type.name === "heading" && first.attrs.level === 1 && !first.attrs.id)
      layout.anchors = [{ from: 0, to: first.nodeSize, id: headingAnchor }];

    await this.fitContent();
    const generated = new GeneratedFlow(snapshot, checkpoint);
    this.pending = await generated.collect("before");
    await this.visitChildren(model, 0);
    this.pending.push(...(await generated.collect("after")));
    await this.flow.apply(this.pending);
    this.signal.throwIfAborted();
    return layout;
  }

  private async fitContent() {
    const { snapshot, layout, text } = this.flow;
    const atoms: PositionedNode[] = [];
    snapshot.model.descendants((node, pos) => {
      const kind = paginationNode(node, pos)?.kind;
      if (node.isBlock && (kind === "atomic" || kind === "image-figure")) {
        atoms.push({ node, pos });
        return false;
      }
      return true;
    });
    for (const { node, pos } of atoms) {
      try {
        await fitAtomicContent(snapshot, node, pos, snapshot.geometry.contentHeight, layout, text);
      } catch (error) {
        this.signal.throwIfAborted();
        throw new PaginationLayoutError(error, { from: pos, to: pos + node.nodeSize });
      }
    }
  }

  private async visitChildren(parent: ModelNode, start: number): Promise<void> {
    let pos = start;
    for (const node of parent.content.content) {
      const listItem = pos === start && parent.type.name === "listItem"
        ? { node: parent, pos: start - 1 }
        : undefined;
      await this.visit(node, pos, listItem);
      pos += node.nodeSize;
    }
  }

  private async visit(node: ModelNode, pos: number, listItem?: PositionedNode): Promise<void> {
    const { snapshot, text } = this.flow;
    await this.flow.checkpoint();
    if (!snapshot.elements.has(pos) || snapshot.completedTables.has(pos)) return;

    try {
      const target = paginationNode(node, pos);
      switch (target?.kind) {
        case "table":
          await paginateTable(this.flow, target.node, target.position, { leading: this.pending });
          this.pending = [];
          return;
        case "image-figure":
          this.pending.push(...TextFlow.units(await text.collect(node, pos)));
          return;
        case "atomic":
          this.pending.push(TextFlow.unit(text.block(node, pos)));
          return;
      }

      if (node.isTextblock) {
        const lines = await text.paragraph(node, pos, "body");
        if (listItem && lines.length) lines[0].anchor = text.anchor(listItem.node, listItem.pos);
        this.pending.push(...TextFlow.units(lines, node.type.name === "heading"));
      } else {
        await this.visitChildren(node, pos + 1);
      }
    } catch (error) {
      this.signal.throwIfAborted();
      if (error instanceof PaginationLayoutError) throw error;
      throw new PaginationLayoutError(error, { from: pos, to: pos + node.nodeSize });
    }
  }
}
