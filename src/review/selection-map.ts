import type { RevisionAnchor, RevisionPoint } from "../../shared/guidance-contract";
import { resolveRevisionAnchor, revisionLocations, selectedQuote } from "./revision-anchor";
import type { SnapshotReadModel } from "./snapshot-reader";

type Run = { node: Text; offset: number };
type Block = {
  anchor: RevisionAnchor;
  root: HTMLElement;
  runs: Run[];
  leaves: { path: number[]; offset: number; length: number }[];
};

/** Only map verified source text. Ignore generated labels, spacers and page furniture. */
export function selectionMap(doc: Document, snapshot: SnapshotReadModel) {
  const byNode = new WeakMap<Node, Block>();
  const byPath = new Map<string, Block>();
  const key = (chapter: string, path: number[]) => JSON.stringify([chapter, ...path]);
  const ids = new Map<string, HTMLElement[]>();
  for (const el of doc.querySelectorAll<HTMLElement>("[data-print-context] [id]")) {
    const list = ids.get(el.id) ?? [];
    list.push(el);
    ids.set(el.id, list);
  }
  for (const { anchor } of revisionLocations(snapshot)) {
    const chapter = snapshot.chapters.find(c => c.id === anchor.chapterId)!;
    const node = resolveRevisionAnchor(snapshot, anchor);
    if (!node) continue;
    const path = [...anchor.path];
    if (chapter.content[0]?.type !== "heading" || chapter.content[0].attrs?.level !== 1) path[0]++;
    const name = ({ id: "abstract", en: "abstract-en" } as Record<string,string>)[chapter.id] ?? chapter.id;
    const id = anchor.nodeId ?? `snapshot-${encodeURIComponent(name)}-${path.join("-")}`;
    const matches = ids.get(id);
    if (matches?.length !== 1) continue;
    const root = matches[0];
    const block: Block = { anchor, root, leaves: [], runs: [] };
    byPath.set(key(chapter.id, anchor.path), block);
    if (!["paragraph","heading","figcaption"].includes(node.type ?? "")) continue;
    let source = "";
    node.content?.forEach((child, i) => {
      if (child.type !== "text" || !child.text) return;
      block.leaves.push({ path: [...anchor.path, i], offset: source.length, length: child.text.length });
      source += child.text;
    });
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let visible = "";
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.parentElement?.closest('[data-editor-page-break],[data-editor-ui],[aria-hidden=true],cite,[data-type=ref-component],[data-variable],[data-math-inline],[data-latex]')) continue;
      block.runs.push({ node: text as Text, offset: visible.length });
      visible += text.textContent;
    }
    if (visible !== source) {
      block.runs = [];
      continue;
    }
    for (const run of block.runs) byNode.set(run.node, block);
  }
  function sourcePoint(text: Node, offset: number, end: boolean) {
    if (text.nodeType === Node.ELEMENT_NODE) {
      const child = text.childNodes[offset - (end ? 1 : 0)];
      if (!child) return;
      text = child;
      while (text.hasChildNodes()) text = (end ? text.lastChild : text.firstChild)!;
      offset = end ? text.textContent?.length ?? 0 : 0;
    }
    const block = byNode.get(text);
    const run = block?.runs.find(value => value.node === text);
    if (!block || !run) return;
    const pos = run.offset + offset;
    const leaf = block.leaves.find(item => end
      ? pos > item.offset && pos <= item.offset + item.length
      : pos >= item.offset && pos < item.offset + item.length);
    if (leaf) return { block, point: { path: leaf.path, offset: pos - leaf.offset } };
  }
  const selection = (range: Range): RevisionAnchor | undefined => {
    const start = sourcePoint(range.startContainer, range.startOffset, false);
    const end = sourcePoint(range.endContainer, range.endOffset, true);
    if (!start || !end || start.block.anchor.chapterId !== end.block.anchor.chapterId) return;
    const chapter = snapshot.chapters.find(c => c.id === start.block.anchor.chapterId)!;
    const points = { start: start.point, end: end.point };
    const quote = selectedQuote(chapter.content, points);
    if (quote) return { ...start.block.anchor, range: points, quote };
  };
  function domPoint(chapter: string, point: RevisionPoint, end: boolean) {
    const block = byPath.get(key(chapter, point.path.slice(0,-1)));
    const leaf = block?.leaves.find(item => item.path[item.path.length-1] === point.path[point.path.length-1]);
    if (!block || !leaf || point.offset > leaf.length) return;
    const pos = leaf.offset + point.offset;
    const run = block.runs.find(item => end
      ? pos > item.offset && pos <= item.offset + item.node.length
      : pos >= item.offset && pos < item.offset + item.node.length);
    if (run) return { node: run.node, offset: pos - run.offset };
  }
  const resolve = (anchor: RevisionAnchor) => {
    const block = byPath.get(key(anchor.chapterId, anchor.path));
    if (!block || !resolveRevisionAnchor(snapshot, anchor)) return;
    const range = doc.createRange();
    if (!anchor.range) range.selectNodeContents(block.root);
    else {
      const start = domPoint(anchor.chapterId, anchor.range.start, false);
      const end = domPoint(anchor.chapterId, anchor.range.end, true);
      if (!start || !end) return;
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      if (range.collapsed) return;
    }
    return range;
  };
  return { selection, resolve };
}
