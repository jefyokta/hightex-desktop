import type { JSONContent } from "@tiptap/core";
import type { ChapterBlockChange } from "./comparison-blocks";
import { diffText, type DiffSegment } from "./comparison-text";

const plainText = (node: JSONContent) =>
  ["paragraph", "heading"].includes(node.type ?? "") &&
  (node.content ?? []).every((child) => child.type === "text")
    ? (node.content ?? []).map((child) => child.text ?? "").join("")
    : undefined;

/** Only unambiguous paired text blocks get word marks; structural changes keep block marks. */
export function chapterInlineChanges(
  before: JSONContent[],
  after: JSONContent[],
  changes: ChapterBlockChange[],
) {
  const main = new Map<number, DiffSegment[]>(),
    branch = new Map<number, DiffSegment[]>();
  for (const change of changes) {
    const length = change.main.to - change.main.from;
    if (length !== change.branch.to - change.branch.from) continue;
    for (let offset = 0; offset < length; offset++) {
      const left = before[change.main.from + offset],
        right = after[change.branch.from + offset];
      if (left.type !== right.type) continue;
      const oldText = plainText(left),
        newText = plainText(right);
      if (oldText === undefined || newText === undefined || oldText === newText)
        continue;
      const segments = diffText(oldText, newText);
      main.set(
        change.main.from + offset,
        segments.filter((segment) => segment.type !== "added"),
      );
      branch.set(
        change.branch.from + offset,
        segments.filter((segment) => segment.type !== "removed"),
      );
    }
  }
  return { main, branch };
}

/** Split only rendered text nodes, preserving links, marks, IDs and resource DOM. */
export function markComparisonText(
  element: Element,
  segments: readonly DiffSegment[],
) {
  if (element.textContent !== segments.map((segment) => segment.text).join(""))
    return;
  const document = element.ownerDocument;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  let offset = 0;
  for (const node of nodes) {
    const end = offset + node.length;
    let segmentStart = 0;
    const fragment = document.createDocumentFragment();
    for (const segment of segments) {
      const segmentEnd = segmentStart + segment.text.length;
      const from = Math.max(offset, segmentStart),
        to = Math.min(end, segmentEnd);
      if (to > from) {
        const text = segment.text.slice(from - segmentStart, to - segmentStart);
        if (segment.type === "same")
          fragment.append(document.createTextNode(text));
        else {
          const mark = document.createElement(
            segment.type === "removed" ? "del" : "ins",
          );
          mark.dataset.compareText = segment.type;
          mark.textContent = text;
          fragment.append(mark);
        }
      }
      segmentStart = segmentEnd;
      if (segmentStart >= end) break;
    }
    node.replaceWith(fragment);
    offset = end;
  }
  element.setAttribute("data-compare-inline", "true");
}
