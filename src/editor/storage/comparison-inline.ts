import type { JSONContent } from "@tiptap/core";
import type { ChapterBlockChange } from "./comparison-blocks";
import { compareTextLeaves, objectKey, type ComparisonLeaf } from "./comparison-ranges";
import { sequenceMatches, tokenize } from "./comparison-text";

const textBlocks = new Set(["paragraph", "heading", "figcaption", "codeBlock"]);
const objects = new Set(["image", "blockMath"]);
export type ChapterHighlights = Map<number, ComparisonLeaf[]>;

interface Part {
  node: JSONContent;
  children: Part[];
  leaves: ComparisonLeaf[];
}

function part(node: JSONContent): Part {
  if (textBlocks.has(node.type!) || objects.has(node.type!))
    return { node, children: [], leaves: [{ node, ranges: [] }] };
  const children = (node.content ?? []).map(part);
  return { node, children, leaves: children.flatMap(child => child.leaves) };
}

function whole(parts: Part[], kind: "added" | "removed") {
  for (const item of parts) for (const leaf of item.leaves) leaf.whole = kind;
}

function text(item: Part) {
  return item.leaves.map(({ node }) => (node.content ?? [])
    .map(child => child.text ?? objectKey(child)).join("")).join("\n");
}

function words(item: Part) {
  const content = item.leaves.map(({ node }) =>
    (node.content ?? []).map(child => child.text ?? " ").join("")).join(" ");
  return tokenize(content).filter(word => /[\p{L}\p{N}]/u.test(word));
}

/** A split must explain words in each resulting paragraph, in order.
 * In particular, repeated words cannot count twice toward the same match. */
function canJoin(single: Part[], many: Part[]) {
  if (single.length !== 1 || many.length < 2 || single[0].node.type !== "paragraph" ||
      !many.every(item => item.node.type === "paragraph")) return false;
  const original = words(single[0]), fragments = many.map(words);
  const matches = sequenceMatches(original, fragments.flat());
  if (matches.length * 2 < original.length) return false;
  let end = 0, cursor = 0;
  return fragments.every(fragment => {
    end += fragment.length;
    const start = cursor;
    while (cursor < matches.length && matches[cursor][1] < end) cursor++;
    return cursor > start && (cursor - start) * 2 >= fragment.length;
  });
}

interface Candidate {
  score: number;
  index: number;
}

function consider(best: Candidate, score: number, index: number) {
  if (score === best.score) best.index = -1;
  if (score > best.score) {
    best.score = score;
    best.index = index;
  }
}

/** In an unequal gap, require a unique best match in both directions.
 * Bound token comparisons as well as the number of possible pairs. */
function similarPairs(left: Part[], right: Part[]) {
  const pairs: [number, number][] = [];
  if (!left.length || !right.length || left.length * right.length > 4_000) return pairs;
  const describe = (item: Part) => ({
    type: item.node.type, words: new Set(words(item)), score: 0, index: -1,
  });
  const a = left.map(describe), b = right.map(describe);
  let budget = 80_000;
  for (const [i, old] of a.entries()) {
    for (const [j, next] of b.entries()) {
      if (old.type !== next.type || !old.words.size || !next.words.size) continue;
      budget -= old.words.size;
      if (budget < 0) return [];
      let shared = 0;
      for (const word of old.words) if (next.words.has(word)) shared++;
      const score = 2 * shared / (old.words.size + next.words.size);
      if (score < 0.5) continue;
      consider(old, score, j);
      consider(next, score, i);
    }
  }
  let previous = -1;
  for (const [i, { index }] of a.entries()) {
    if (index < 0 || b[index].index !== i) continue;
    if (index <= previous) return [];
    previous = index;
    pairs.push([i, index]);
  }
  return pairs;
}

function comparePair(left: Part, right: Part) {
  const type = left.node.type!;
  if (type !== right.node.type) {
    whole([left], "removed");
    whole([right], "added");
  } else if (textBlocks.has(type)) {
    compareTextLeaves(left.leaves, right.leaves);
  } else if (objects.has(type)) {
    if (objectKey(left.node) !== objectKey(right.node)) {
      whole([left], "removed");
      whole([right], "added");
    }
  } else {
    compareSiblings(left.children, right.children);
  }
}

function identity({ node }: Part) {
  return node.attrs?.id ? JSON.stringify([node.type, node.attrs.id]) : undefined;
}

function siblingMatches(left: Part[], right: Part[]) {
  const oldIds = new Set(left.map(identity)), newIds = new Set(right.map(identity));
  const key = (item: Part) => {
    const id = identity(item);
    return id && oldIds.has(id) && newIds.has(id) ? id : JSON.stringify([item.node.type, text(item)]);
  };
  return sequenceMatches(left.map(key), right.map(key), 80_000, false);
}

/** Align stable siblings first, then refine only the gaps between those anchors. */
function compareSiblings(left: Part[], right: Part[], gap = false) {
  if (!left.length || !right.length) {
    whole(left, "removed");
    whole(right, "added");
    return;
  }
  if (left.length === 1 && right.length === 1) return comparePair(left[0], right[0]);
  if (canJoin(left, right) || canJoin(right, left)) {
    compareTextLeaves(left.flatMap(p => p.leaves), right.flatMap(p => p.leaves));
    return;
  }
  if (gap && left.length === right.length) {
    left.forEach((item, index) => comparePair(item, right[index]));
    return;
  }
  const pairs = gap ? similarPairs(left, right) : siblingMatches(left, right);
  let i = 0, j = 0;
  const unmatched = (x: number, y: number) => {
    if (i === x && j === y) return;
    if (!gap) compareSiblings(left.slice(i, x), right.slice(j, y), true);
    else {
      whole(left.slice(i, x), "removed");
      whole(right.slice(j, y), "added");
    }
  };
  for (const [x, y] of pairs) {
    unmatched(x, y);
    comparePair(left[x], right[y]);
    i = x + 1;
    j = y + 1;
  }
  unmatched(left.length, right.length);
}

/** Input uses the same normalized identities as navigation. Leaf order within
 * each top-level block maps back to the authored renderer without changing IDs. */
export function chapterInlineChanges(
  before: JSONContent[], after: JSONContent[], changes: ChapterBlockChange[],
) {
  const main: ChapterHighlights = new Map(), branch: ChapterHighlights = new Map();
  const contentChanges = new Set<ChapterBlockChange>();
  const collect = (items: Part[], offset: number, map: ChapterHighlights) => {
    items.forEach(({ leaves }, index) => {
      // A paired, unchanged side of a nested insertion needs only a margin indicator.
      if (leaves.length) map.set(offset + index, leaves);
    });
  };
  for (const change of changes) {
    const left = before.slice(change.main.from, change.main.to).map(part);
    const right = after.slice(change.branch.from, change.branch.to).map(part);
    if (!left.length || !right.length) continue;
    compareSiblings(left, right);
    if ([...left, ...right].some(item => item.leaves.some(leaf =>
      leaf.whole || leaf.ranges.some(range => range.kind !== "format"))))
      contentChanges.add(change);
    collect(left, change.main.from, main);
    collect(right, change.branch.from, branch);
  }
  return { main, branch, contentChanges };
}
