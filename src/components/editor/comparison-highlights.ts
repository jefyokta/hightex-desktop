import type { ComparisonLeaf, TextRange } from "@/editor/storage/comparison-ranges";

const blocks: Record<string, string> = {
  paragraph: "p", heading: "h1,h2,h3,h4,h5,h6", figcaption: "figcaption",
  codeBlock: "pre", image: ".node-image", blockMath: "[data-latex]",
};
const blockSelector = Object.values(blocks).join(",");
const atoms: Record<string, string> = {
  cite: "cite", refComponent: 'a[data-type="ref-component"]', variable: "[data-variable]",
  mathInline: "[data-math-inline]", hardBreak: "br", dots: "[data-dots]",
};
const atomSelector = Object.values(atoms).join(",");

interface Piece {
  node: Text | Element;
  start: number;
  end: number;
}

/** Read authored text through mark wrappers, treating generated DOM as opaque.
 * Check the entire projection before touching any part of a changed block. */
function project(element: Element, leaf: ComparisonLeaf) {
  const slots = new Map<number, string>();
  let expected = "";
  for (const child of leaf.node.content ?? []) {
    if (child.type === "text") expected += child.text ?? "";
    else {
      slots.set(expected.length, child.type!);
      expected += "\uFFFC";
    }
  }
  const pieces: Piece[] = [];
  let text = "";
  function walk(parent: Element): boolean {
    for (const node of Array.from(parent.childNodes)) {
      const start = text.length;
      if (node instanceof Text) text += node.data;
      else if (node instanceof Element && node.matches("[data-editor-page-break],.ProseMirror-trailingBreak,img.ProseMirror-separator")) continue;
      else if (node instanceof Element && node.matches(atomSelector)) {
        const type = slots.get(start);
        if (!type || !atoms[type] || !node.matches(atoms[type])) return false;
        slots.delete(start);
        text += "\uFFFC";
      } else {
        if (node instanceof Element && !walk(node)) return false;
        continue;
      }
      pieces.push({ node, start, end: text.length });
    }
    return true;
  }
  return walk(element) && !slots.size && text === expected ? pieces : undefined;
}

function markText(node: Text, start: number, end: number, ranges: TextRange[], first: number) {
  const document = node.ownerDocument;
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (let i = first; i < ranges.length && ranges[i].from < end; i++) {
    const { from, to, kind } = ranges[i];
    const left = Math.max(0, from - start), right = Math.min(end, to) - start;
    if (left > cursor) fragment.append(node.data.slice(cursor, left));
    const mark = document.createElement(kind === "removed" ? "del" : kind === "added" ? "ins" : "span");
    mark.dataset.compareText = kind;
    mark.textContent = node.data.slice(left, right);
    fragment.append(mark);
    cursor = right;
  }
  if (cursor < node.length) fragment.append(node.data.slice(cursor));
  node.replaceWith(fragment);
}

function insertAnchor(element: Element, pieces: Piece[], offset: number) {
  const piece = pieces.find(p => p.end > offset) ?? pieces[pieces.length - 1];
  const marker = element.ownerDocument.createElement("span");
  marker.dataset.compareAnchor = "";
  if (!piece) element.append(marker);
  else if (piece.node instanceof Text && offset > piece.start && offset < piece.end) {
    // Only the suffix can contain later highlights. Keep its absolute offsets.
    piece.node = piece.node.splitText(offset - piece.start);
    piece.start = offset;
    piece.node.before(marker);
  } else if (offset === piece.end) piece.node.after(marker);
  else piece.node.before(marker);
}

function decorate(element: Element, leaf: ComparisonLeaf, pieces: Piece[]) {
  if (leaf.whole) {
    element.setAttribute("data-compare-object", leaf.whole);
    return;
  }
  if (leaf.anchor !== undefined && (!leaf.ranges.length || leaf.anchor < leaf.ranges[0].from))
    insertAnchor(element, pieces, leaf.anchor);
  let first = 0;
  for (const { node, start, end } of pieces) {
    while (first < leaf.ranges.length && leaf.ranges[first].to <= start) first++;
    if (first >= leaf.ranges.length || leaf.ranges[first].from >= end) continue;
    if (node instanceof Text) markText(node, start, end, leaf.ranges, first);
    else node.setAttribute("data-compare-object", leaf.ranges[first].kind);
  }
}

function projectChanges(root: Element, leaves: ComparisonLeaf[]) {
  const elements = root.matches(blockSelector) ? [root] : Array.from(root.querySelectorAll(blockSelector));
  if (elements.length !== leaves.length) return;
  const plans: { element: Element; leaf: ComparisonLeaf; pieces: Piece[] }[] = [];
  for (const [index, leaf] of leaves.entries()) {
    const element = elements[index];
    if (!element.matches(blocks[leaf.node.type!])) return;
    if (!leaf.whole && !leaf.ranges.length && leaf.anchor === undefined) continue;
    const pieces = leaf.whole ? [] : project(element, leaf);
    if (!pieces) return;
    plans.push({ element, leaf, pieces });
  }
  return plans;
}

export function markComparisonText(root: Element, leaves: ComparisonLeaf[]) {
  const plans = projectChanges(root, leaves);
  if (!plans) return;
  for (const plan of plans) decorate(plan.element, plan.leaf, plan.pieces);
  root.setAttribute("data-compare-inline", "true");
}

export function comparisonRects(root: Element, leaves: ComparisonLeaf[]) {
  const rects: { box: DOMRect; kind: string }[] = [];
  for (const { element, leaf, pieces } of projectChanges(root, leaves) ?? []) {
    if (leaf.whole) rects.push({ box: element.getBoundingClientRect(), kind: leaf.whole });
    for (const { node, start, end } of pieces) {
      for (const { from, to, kind } of leaf.ranges) {
        if (to <= start || from >= end) continue;
        if (node instanceof Text) {
          const range = document.createRange();
          range.setStart(node, Math.max(from - start, 0));
          range.setEnd(node, Math.min(to, end) - start);
          for (const box of range.getClientRects()) rects.push({ box, kind });
        } else rects.push({ box: node.getBoundingClientRect(), kind });
      }
    }
  }
  return rects;
}
