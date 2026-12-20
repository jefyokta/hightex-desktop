import type { JSONContent } from "@tiptap/core";
import type { RevisionAnchor } from "../../shared/guidance-contract";
import type { SnapshotReadModel } from "./snapshot-reader";
import { textOf } from "@/utils/text-of";

export interface RevisionLocation {
  label: string;
  anchor: RevisionAnchor;
}

function quoteOf(node: JSONContent) {
  const quote = (
    textOf(node) ||
    String(node.attrs?.latex ?? "") ||
    node.type ||
    ""
  ).slice(0, 1000);
  // A quote must survive JSON/PHP UTF-8 transport without a lone surrogate.
  return /[\uD800-\uDBFF]$/.test(quote) ? quote.slice(0, -1) : quote;
}

export function revisionLocations(
  snapshot: SnapshotReadModel,
): RevisionLocation[] {
  const locations: RevisionLocation[] = [];
  for (const chapter of snapshot.chapters) {
    const visit = (node: JSONContent, path: number[]) => {
      if (
        [
          "paragraph",
          "heading",
          "figcaption",
          "blockMath",
          "imageFigure",
          "figureTable",
        ].includes(node.type ?? "")
      ) {
        const quote = quoteOf(node);
        if (quote)
          locations.push({
            label: `${chapter.id} · ${quote.slice(0, 110)}`,
            anchor: {
              snapshotSha256: snapshot.sha256,
              chapterId: chapter.id,
              path,
              ...(typeof node.attrs?.id === "string" && node.attrs.id
                ? { nodeId: node.attrs.id }
                : {}),
              quote,
            },
          });
      }
      node.content?.forEach((child, index) => visit(child, [...path, index]));
    };
    chapter.content.forEach((node, index) => visit(node, [index]));
  }
  return locations;
}

/** A source link belongs to its original immutable snapshot, not to the current editor. */
export function resolveRevisionAnchor(
  snapshot: SnapshotReadModel,
  anchor: RevisionAnchor,
): JSONContent | undefined {
  if (snapshot.sha256 !== anchor.snapshotSha256) return;
  const chapter = snapshot.chapters.find(
    (chapter) => chapter.id === anchor.chapterId,
  );
  return chapter && resolveSourceBlock(chapter.content, anchor);
}

/** A live draft needs an authored block ID as well as the original path and text. */
export function matchesDraftBlock(content: readonly JSONContent[], anchor: RevisionAnchor) {
  return Boolean(anchor.nodeId && resolveSourceBlock(content, anchor));
}

function resolveSourceBlock(source: readonly JSONContent[], anchor: RevisionAnchor) {
  let content: readonly JSONContent[] | undefined = source;
  let node: JSONContent | undefined;
  for (const index of anchor.path) {
    node = content?.[index];
    content = node?.content;
  }
  if (!node || (anchor.nodeId && node.attrs?.id !== anchor.nodeId)) return;
  if (anchor.range && anchor.range.start.path.slice(0,-1).join(".") !== anchor.path.join(".")) return;
  const quote = anchor.range ? selectedQuote(source, anchor.range) : quoteOf(node);
  return quote === anchor.quote ? node : undefined;
}

/** Offsets count UTF-16 code units in authored text leaves, never rendered labels. */
export function selectedQuote(content: readonly JSONContent[], range: NonNullable<RevisionAnchor["range"]>) {
  let active = false, done = false, invalid = false;
  let previous: string | undefined;
  let quote = "";
  const visit = (node: JSONContent, path: number[]) => {
    if (done || invalid) return;
    if (active && node.type === "hardBreak") quote += "\n";
    if (node.type === "text") {
      const first = range.start.path.join(".") === path.join(".");
      const last = range.end.path.join(".") === path.join(".");
      if (first) active = true;
      if (!active) return;
      const text = node.text ?? "";
      const start = first ? range.start.offset : 0;
      const end = last ? range.end.offset : text.length;
      const part = text.slice(start, end);
      if (start >= end || end > text.length || /^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(part)) invalid = true;
      const parent = path.slice(0,-1).join(".");
      if (previous && previous !== parent) quote += "\n";
      previous = parent;
      quote += part;
      if (quote.length > 2000) invalid = true;
      done = last;
    }
    node.content?.forEach((child, i) => visit(child, [...path, i]));
  };
  content.forEach((node,i) => visit(node,[i]));
  return done && !invalid && Array.from(quote).length <= 1000 ? quote.trim() || undefined : undefined;
}
