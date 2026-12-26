import { DraftTyping } from "./draft-typing";
import type { Draft, Preview } from "./session";

// Overlay only. The editor's own node views and layout remain mounted.
export class DraftMarker {
  private readonly bar = document.createElement("div");
  private readonly caret = document.createElement("div");
  private readonly observer = new ResizeObserver(() => this.position());
  private readonly view;
  private readonly page;
  private readonly scroll;
  private proposal?: Preview;
  private frame = 0;
  private following = true;

  readonly typing: DraftTyping;

  constructor(private draft: Draft, private paused: () => void, animating: (running: boolean) => void) {
    this.typing = new DraftTyping(draft, animating, this.paint);
    this.view = draft.editor.view;
    this.page = this.view.dom.closest<HTMLElement>(".page")!;
    this.scroll = this.page.closest<HTMLElement>("#main-scroll");
    this.bar.className = "mcp-range";
    this.caret.className = "mcp-caret";
    this.page.append(this.bar, this.caret);
    this.observer.observe(this.view.dom);
    this.scroll?.addEventListener("wheel", this.pause);
    this.scroll?.addEventListener("touchmove", this.pause);
    draft.editor.on("transaction", this.refresh);
    this.position();
  }

  private refresh = () => {
    if (!this.draft.review.current) return;
    this.typing.refresh();
    this.position();
  };

  private pause = () => {
    this.following = false;
    this.paused();
  };

  follow() {
    this.following = true;
    this.position();
  }

  show(proposal?: Preview) {
    if (this.proposal === proposal || !this.draft.review.current) return;
    this.draft.review.show(proposal?.state, proposal?.presentation);
    this.proposal = proposal;
    if (proposal) this.typing.show(proposal);
    else this.typing.finish();
    this.position();
  }

  private position = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.paint);
  };

  private paint = () => {
    if (!this.draft.review.current) return;
    const range = this.proposal?.range ?? this.draft.range;
    const end = this.typing.caret ?? this.proposal?.end ?? range.to;
    const tail = this.view.state.doc.resolve(end).nodeBefore;
    const last = this.view.coordsAtPos(this.typing.caret === undefined && !range.inline &&
      tail?.isTextblock && end > range.from ? end - 1 : end, -1);
    const first = this.view.coordsAtPos(range.from);
    const rect = this.page.getBoundingClientRect();
    const scale = rect.width / this.page.offsetWidth || 1;
    this.bar.style.top = (first.top - rect.top) / scale + "px";
    this.bar.style.height = Math.max(20, (last.bottom - first.top) / scale) + "px";
    this.caret.style.left = (last.left - rect.left) / scale + "px";
    this.caret.style.top = (last.top - rect.top) / scale + "px";
    this.caret.style.height = Math.min(26, Math.max(16, (last.bottom - last.top) / scale)) + "px";
    if (this.following && this.scroll) {
      const bounds = this.scroll.getBoundingClientRect();
      if (last.top < bounds.top + 32 || last.bottom > bounds.bottom - 128)
        this.scroll.scrollBy({ top: last.top - bounds.top - bounds.height * .42 });
    }
  };

  destroy() {
    this.draft.editor.off("transaction", this.refresh);
    this.typing.destroy();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.scroll?.removeEventListener("wheel", this.pause);
    this.scroll?.removeEventListener("touchmove", this.pause);
    this.bar.remove();
    this.caret.remove();
  }
}
