/// <reference lib="es2022.intl" />
import type { Node as PMNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import type { Draft, Preview } from "./session";

const highlightName = "hightex-draft-pending";
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

type Span = { start: number; end: number; pos: number };
type RevealRange = { cursor: number; end: number };

// Compare rendered prose, independent of changing HTX delimiters, marks and IDs.
// Positions in text and in ProseMirror both count UTF-16 code units.
function prose(doc: PMNode, from: number, to: number) {
  const spans: Span[] = [];
  let text = "";
  doc.nodesBetween(from, to, (node, pos) => {
    if ((node.isAtom && !node.isText) || node.type.name === "table" || node.type.name === "figureTable") {
      text += "\uFFFC";
      return false;
    }
    if (node.isTextblock && text) text += "\n";
    if (!node.text) return;
    const start = text.length;
    const left = Math.max(pos, from);
    text += node.text.slice(left - pos, to - pos);
    spans.push({ start, end: text.length, pos: left });
  });
  return { text, spans };
}

export function typingWindow(previous: string, next: string, pending?: RevealRange): RevealRange {
  if (previous === next && pending) return { ...pending };
  const limit = Math.min(previous.length, next.length);
  let cursor = 0;
  while (cursor < limit && previous[cursor] === next[cursor]) cursor++;
  let suffix = 0;
  while (suffix < limit - cursor && previous[previous.length - suffix - 1] === next[next.length - suffix - 1])
    suffix++;
  // An evaluation or append can arrive before the previous reveal finishes.
  if (pending) {
    cursor = Math.min(cursor, pending.cursor);
    suffix = Math.min(suffix, previous.length - pending.end);
  }
  return { cursor, end: next.length - suffix };
}

/** Mask only the untyped text. The editor always lays out one complete, valid projection. */
export class DraftTyping {
  private readonly view: EditorView;
  private readonly motion = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly mask = new Highlight();
  private text: string;
  private pending?: RevealRange;
  private segments?: Intl.Segments;
  private spans: Span[] = [];
  private ranges: { span: Span; range: Range }[] = [];
  private index = 0;
  private frame = 0;
  private skipped = false;
  private speed = 0;
  private started = 0;
  private offset = 0;
  caret?: number;

  constructor(private draft: Draft, private changed: (running: boolean) => void,
      private position: () => void) {
    this.view = draft.editor.view;
    this.text = prose(draft.doc, draft.range.from, draft.range.to).text;
    this.motion.addEventListener("change", this.finish);
  }

  show(proposal: Preview) {
    if (this.skipped || ["delete", "move"].includes(this.draft.begin.action)) return;
    const { text, spans } = prose(proposal.state.doc, proposal.range.from, proposal.end);
    const pending = typingWindow(this.text, text, this.pending);
    this.text = text;
    if (this.motion.matches || pending.cursor >= pending.end || !spans.length) return this.finish();
    this.segments = graphemes.segment(text);
    pending.cursor = this.segments.containing(pending.cursor)?.index ?? pending.cursor;
    const last = this.segments.containing(pending.end - 1);
    if (last) pending.end = last.index + last.segment.length;
    this.spans = spans.filter(span => span.start < pending.end && span.end > pending.cursor);
    if (!this.spans.length) return this.finish();
    const running = !!this.pending;
    this.pending = pending;
    const final = this.draft.status === "review";
    this.speed = Math.max(78, (pending.end - pending.cursor) / (final ? .75 : 2.5));
    this.started = performance.now();
    this.offset = pending.cursor;
    this.refresh();
    if (!running) {
      this.changed(true);
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  // Pagination can replace text DOM while keeping the same document positions.
  refresh() {
    if (!this.pending) return;
    const { cursor, end } = this.pending;
    this.mask.clear();
    this.index = 0;
    this.ranges = this.spans.filter(span => span.end > cursor).map(span => {
      const from = this.view.domAtPos(span.pos, 1);
      const to = this.view.domAtPos(span.pos + Math.min(span.end, end) - span.start, -1);
      const range = document.createRange();
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
      this.mask.add(range);
      return { span, range };
    });
    CSS.highlights.set(highlightName, this.mask);
    this.paint(cursor);
  }

  private paint(cursor: number) {
    while (this.index < this.ranges.length && cursor >= this.ranges[this.index].span.end)
      this.mask.delete(this.ranges[this.index++].range);
    const item = this.ranges[this.index];
    if (!item) return this.finish();
    this.caret = item.span.pos + Math.max(0, cursor - item.span.start);
    const start = this.view.domAtPos(this.caret, 1);
    item.range.setStart(start.node, start.offset);
  }

  private tick = (now: number) => {
    if (!this.pending || !this.draft.review.current) return this.finish();
    const target = this.offset + Math.floor(Math.max(0, now - this.started) * this.speed / 1000);
    if (target >= this.pending.end) return this.finish();
    const cursor = this.segments?.containing(target)?.index ?? target;
    if (cursor !== this.pending.cursor) {
      this.pending.cursor = cursor;
      this.paint(cursor);
      this.position();
    }
    if (this.pending) this.frame = requestAnimationFrame(this.tick);
  };

  skip() {
    this.skipped = true;
    this.finish();
  }

  finish = () => {
    if (!this.pending) return;
    this.clear();
    this.changed(false);
    this.position();
  };

  private clear() {
    cancelAnimationFrame(this.frame);
    if (CSS.highlights.get(highlightName) === this.mask) CSS.highlights.delete(highlightName);
    this.mask.clear();
    this.pending = undefined;
    this.caret = undefined;
    this.segments = undefined;
    this.ranges = [];
    this.spans = [];
  }

  destroy() {
    this.motion.removeEventListener("change", this.finish);
    this.clear();
  }
}
