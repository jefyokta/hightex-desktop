import type { Editor } from "@tiptap/core";
import type { WritingCall } from "../../shared/writing";
import { t } from "@/utils/lang";
import { blockRange, chapterRevision } from "./document-tools";
import { requireChapter } from "@/editor/htx";
import { checkpoint } from "./revisions";
import { portion } from "./inspection";

type Interaction = Extract<WritingCall, { name: "guide_user" | "ask_user" | "report_progress" | "list_comments" | "manage_comment" | "create_checkpoint" }>;
type Target = Extract<Interaction, { name: "guide_user" }>["args"];
export type Location = Omit<Target, "action">;
export type Note = { replies: { role: "agent" | "user"; text: string }[]; author: string; id: string; text: string; target: Location; resolved: boolean };
type Pending = { id: string; text: string; target?: Location; action: "navigate" | "highlight" | "question" | "add" | "reply" | "resolve" | "checkpoint"; note?: Note };

export class Collaboration {
  pending?: Pending;
  progress = "";
  private notes = new Map<string, Note>();
  private decisions = new Map<string, { id: string; status: string; answer?: string }>();
  private timer?: ReturnType<typeof setTimeout>;
  private progressTimer?: ReturnType<typeof setTimeout>;
  private highlightTimer?: ReturnType<typeof setTimeout>;
  private highlighted?: Editor;
  private applying = false;

  constructor(private live: () => Editor, private open: (chapter: string) => Promise<Editor>,
    private refresh: () => void, private signal: AbortSignal, private available: () => boolean, private agent: () => string) {}

  private clearHighlight = () => {
    clearTimeout(this.highlightTimer);
    if (this.highlighted) CSS.highlights?.delete("hightex-agent");
    this.highlighted?.off("update", this.clearHighlight);
    this.highlighted = undefined;
  };

  clear() {
    this.clearHighlight();
    clearTimeout(this.timer);
    clearTimeout(this.progressTimer);
    this.notes.clear();
    this.pending = undefined;
    this.decisions.clear();
    this.progress = "";
  }

  handle(call: Interaction) {
    if (call.name === "report_progress") {
      clearTimeout(this.progressTimer);
      this.progress = call.args.text;
      this.progressTimer = setTimeout(() => { this.progress = ""; this.refresh(); }, 30000);
      return { displayed: !!this.progress };
    }
    if (call.name === "list_comments") {
      const { id } = call.args;
      const items = [...this.notes.values()].filter(note => !id || note.id === id);
      return { ...portion(items, call.args), pending: this.pending?.note?.id };
    }
    if (call.name === "ask_user" && call.args.id) {
      const decision = this.decisions.get(call.args.id);
      if (decision) return decision;
      return { status: this.pending?.id === call.args.id ? "waiting" : "unknown" };
    }
    if (this.pending || this.applying) throw Error("A user decision is pending");
    const id = crypto.randomUUID();
    let item: Pending;
    if (call.name === "guide_user") item = { id, action: call.args.action, target: call.args, text: t("mcp.show") };
    else if (call.name === "create_checkpoint") item = { id, action: "checkpoint", text: t("mcp.checkpoint") };
    else if (call.name === "ask_user" && call.args.question) item = { id, action: "question", text: call.args.question };
    else if (call.name === "manage_comment") {
      const { target, text, action } = call.args;
      const note = action === "add" && target && text ? { id, text, target, author: this.agent(), resolved: false, replies: [] } :
        (action === "resolve" || action === "reply" && text) && call.args.id ? this.notes.get(call.args.id) : undefined;
      if (!note || note.resolved) throw Error("Missing comment target, text or valid id");
      if (action === "reply" && note.replies.length >= 100) throw Error("Comment thread is full");
      item = { id, action, note, text: action === "reply" ? text! : note.text, target: note.target };
    } else throw Error("Missing question or id");
    this.pending = item;
    this.timer = setTimeout(() => this.finish(item, "expired"), 120000);
    return { id, status: "waiting", poll: "ask_user with id" };
  }

  private finish(item: Pending, status: string, answer?: string) {
    if (this.pending !== item) return;
    clearTimeout(this.timer);
    this.decisions.set(item.id, { id: item.id, status, answer });
    if (this.decisions.size > 50) this.decisions.delete(this.decisions.keys().next().value!);
    this.pending = undefined;
    this.refresh();
  }

  async decide(item: Pending, allow: boolean, answer?: string) {
    if (item !== this.pending || this.applying) return;
    if (!allow) return this.finish(item, "cancelled");
    if (item.action !== "question" && !this.available()) throw Error(t("writing.busy"));
    this.applying = true;
    clearTimeout(this.timer);
    try {
      if (item.target) {
        await this.locate(item.target, item.action !== "navigate");
        if (this.pending !== item) return;
        if (item.note) {
          const replies = item.action === "reply"
            ? [...item.note.replies, { role: "agent" as const, text: item.text }] : item.note.replies;
          this.notes.set(item.note.id, { ...item.note, replies, resolved: item.action === "resolve" });
        }
      }
      if (item.action === "checkpoint") answer = await checkpoint(this.live(), this.signal);
      this.finish(item, "accepted", answer);
    } catch (error) {
      this.finish(item, "failed");
      throw error;
    } finally { this.applying = false; }
  }

  private async locate(target: Location, highlight: boolean) {
    const editor = await this.open(target.chapter);
    const doc = editor.state.doc;
    const hash = await chapterRevision(editor);
    this.signal.throwIfAborted();
    if (doc !== editor.state.doc || hash !== target.revision || editor !== this.live() || requireChapter(editor).getChapter() !== target.chapter)
      throw Error(t("mcp.sourceStale"));
    const range = blockRange(editor.state.doc, requireChapter(editor), { ...target, draftId: "show", action: "replace" });
    const node = editor.view.nodeDOM(range.from);
    if (node instanceof Element) node.scrollIntoView({ block: "center" });
    if (highlight && CSS.highlights) {
      this.clearHighlight();
      const a = editor.view.domAtPos(range.from), b = editor.view.domAtPos(range.to);
      const mark = new Range();
      mark.setStart(a.node, a.offset);
      mark.setEnd(b.node, b.offset);
      CSS.highlights.set("hightex-agent", new Highlight(mark));
      this.highlighted = editor;
      editor.on("update", this.clearHighlight);
      this.highlightTimer = setTimeout(this.clearHighlight, 12000);
    }
  }

  async visit(target: Location, note?: Note, reply?: string) {
    if (!this.available() || this.applying || this.pending) throw Error(t("writing.busy"));
    if (note && (this.notes.get(note.id) !== note || note.resolved)) throw Error(t("mcp.staleNote"));
    this.applying = true;
    try {
      await this.locate(target, true);
      if (!note || this.notes.get(note.id) !== note) return;
      if (reply !== undefined) {
        if (!reply.trim() || reply.length > 2000 || note.replies.length >= 100) throw Error(t("mcp.replyLimit"));
        this.notes.set(note.id, { ...note, replies: [...note.replies, { role: "user", text: reply.trim() }] });
      } else this.notes.set(note.id, { ...note, resolved: true });
    } finally {
      this.applying = false;
      this.refresh();
    }
  }

  get busy() { return this.applying; }
  get comments() { return [...this.notes.values()].filter(note => !note.resolved); }
}
