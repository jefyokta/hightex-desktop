import type { JSONContent } from "@tiptap/core";
import { sequenceMatches, tokenize } from "./comparison-text";

export type Highlight = "removed" | "added" | "format";
export type TextRange = { from: number; to: number; kind: Highlight };

export interface ComparisonLeaf {
  node: JSONContent;
  ranges: TextRange[];
  whole?: Highlight;
  /** Position opposite a pure insertion/deletion, for paired scrolling. */
  anchor?: number;
}

interface Token {
  key: string;
  leaf?: ComparisonLeaf;
  start: number;
  length: number;
}

interface Run {
  end: number;
  style: string;
}

// The comparison model already normalizes citation keys and image identities.
// Labels rendered from references and generated node IDs are not authored words.
export function objectKey(node: JSONContent) {
  const attrs = { ...node.attrs };
  delete attrs.id;
  if (node.type === "refComponent") delete attrs.label;
  return JSON.stringify([node.type, attrs]);
}

function formatting(node: JSONContent) {
  return (node.marks ?? []).map(mark => {
    const attrs = { ...mark.attrs };
    if (mark.type === "note") {
      delete attrs.id;
      delete attrs.created;
    }
    return JSON.stringify([mark.type, attrs]);
  }).sort().join("\n");
}

/** Offsets count UTF-16 text and one unit per inline object, never the characters
 * produced by rendering a citation, reference, variable or KaTeX formula. */
function stream(leaves: ComparisonLeaf[]) {
  const tokens: Token[] = [];
  const runs = new Map<ComparisonLeaf, Run[]>();
  for (const leaf of leaves) {
    let start = 0, end = 0, text = "";
    const styles: Run[] = [];
    runs.set(leaf, styles);
    const flush = () => {
      for (const word of tokenize(text)) {
        tokens.push({ key: word, leaf, start, length: word.length });
        start += word.length;
      }
      text = "";
    };
    if (tokens.length && tokens[tokens.length - 1].key.trim() &&
        !/^\s/.test(leaf.node.content?.[0]?.text ?? "")) {
      // A virtual separator lets a paragraph split match an existing space.
      tokens.push({ key: " ", start: 0, length: 1 });
    }
    for (const child of leaf.node.content ?? []) {
      if (child.type === "text") {
        text += child.text ?? "";
        end += child.text?.length ?? 0;
      } else {
        flush();
        tokens.push({ key: objectKey(child), leaf, start, length: 1 });
        start++;
        end++;
      }
      styles.push({ end, style: formatting(child) });
    }
    flush();
  }
  let runIndex = 0, current: ComparisonLeaf | undefined;
  return {
    tokens,
    styleAt(leaf: ComparisonLeaf, offset: number) {
      if (current !== leaf) { current = leaf; runIndex = 0; }
      const styles = runs.get(leaf)!;
      while (styles[runIndex].end <= offset) runIndex++;
      return styles[runIndex];
    },
  };
}

function highlight(token: Token, kind: Highlight, offset = 0, length = token.length) {
  if (!token.leaf) return;
  const from = token.start + offset;
  const ranges = token.leaf.ranges;
  const last = ranges[ranges.length - 1];
  if (last?.kind === kind && last.to === from) last.to += length;
  else ranges.push({ from, to: from + length, kind });
}

function highlightGap(tokens: Token[], start: number, end: number, kind: Highlight) {
  if (start === end) return;
  let from = start, to = end;
  while (from < to && !tokens[from].key.trim()) from++;
  while (to > from && !tokens[to - 1].key.trim()) to--;
  // Preserve whitespace-only edits, but leave separators outside changed words.
  if (from === to) from = start;
  for (let i = from; i < to; i++) highlight(tokens[i], kind);
}

function anchor(tokens: Token[], at: number) {
  const token = tokens[at] ?? tokens[at - 1];
  if (token?.leaf && token.leaf.anchor === undefined)
    token.leaf.anchor = token.start + (at === tokens.length ? token.length : 0);
}

export function compareTextLeaves(before: ComparisonLeaf[], after: ComparisonLeaf[]) {
  const a = stream(before), b = stream(after);
  const matches = sequenceMatches(a.tokens.map(t => t.key), b.tokens.map(t => t.key));
  let i = 0, j = 0;
  matches.push([a.tokens.length, b.tokens.length]);
  for (const [x, y] of matches) {
    if (i === x && j < y) anchor(a.tokens, i);
    if (j === y && i < x) anchor(b.tokens, j);
    highlightGap(a.tokens, i, x, "removed");
    highlightGap(b.tokens, j, y, "added");
    const left = a.tokens[x], right = b.tokens[y];
    i = x + 1;
    j = y + 1;
    if (!left?.leaf || !right?.leaf) continue;
    // A mark may begin or end in the middle of an unchanged word.
    let offset = 0;
    while (offset < left.length) {
      const oldRun = a.styleAt(left.leaf, left.start + offset);
      const newRun = b.styleAt(right.leaf, right.start + offset);
      const end = Math.min(left.length, oldRun.end - left.start, newRun.end - right.start);
      if (oldRun.style !== newRun.style) {
        highlight(left, "format", offset, end - offset);
        highlight(right, "format", offset, end - offset);
      }
      offset = end;
    }
  }
}
