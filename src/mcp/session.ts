import { documentHealth } from "./health";
import { Collaboration } from "./collaboration";
import { changes } from "./revisions";
import { inspectLayout } from "./layout";
import { Attachments } from "./attachments";
import type { Editor, JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PMNode } from "@tiptap/pm/model";
import { blockRange, chapterRevision, selection, selectionRevision, revision, readDocumentTool } from "./document-tools";
import { allowsWritingTool, readsDocument, type MetadataChange, type WritingCall, type WritingMode, type WritingReply } from "../../shared/writing";
import { chapterGuide } from "./chapter-guide";
import { metadataOf, metadataRevision, patchedMetadata, saveMetadata, type Metadata } from "./metadata";
import { checkWorkspace } from "./workspace";
import { htxContext, prepareChange, requireChapter,
  writingSnapshot, type EditRange } from "@/editor/htx";
import { getEditorChapter, getEditorChapterBuffer, markReviewSaved, rememberRestoredSource } from "@/editor/event";
import { chapterTrailingContent } from "@/editor/chapter/trailing-content";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { ReviewState, type ReviewPresentation } from "@/editor/review-state";
import { projectDraft } from "./project-draft";
import { normalizeTransactionIds } from "@/editor/extensions/uuid/normalize-editor";
import { writingWarnings } from "./warnings";
import { t } from "@/utils/lang";
import { abortPendingWrite } from "@/editor/storage/hightex-db";
import { DraftResources } from "./resources";

type Begin = Extract<WritingCall, { name: "begin_draft" }>["args"];
type Status = "writing" | "evaluating" | "review" | "error" | "applying" | "accepted" | "rejected" | "cancelled";
export type Preview = { state: EditorState; end: number; presentation: ReviewPresentation; nodes: JSONContent[]; range: EditRange };
export type Draft = {
  context?: ReturnType<typeof htxContext>;
  review: ReviewState; warnings?: string[];
  paragraphIds: string[]; revising?: boolean;
  begin: Begin; range: EditRange; doc: PMNode; editor: Editor; markdown: string;
  revision: number; status: Status; resources: DraftResources; preview?: Preview; error?: string;
};
export type MetadataDraft = {
  begin: MetadataChange; editor: Editor; before: Metadata; after: Metadata;
  revision: number; status: Status; error?: string; warnings?: string[];
};
type Proposal = Draft | MetadataDraft;
type HistoryItem = { chapter: string; before: JSONContent[]; original?: JSONContent[]; after: string }
  | { metadata: true; before: Metadata; after: Metadata };
type Receipt = { draftId: string; revision: number; status: Status; error?: string; warnings?: string[] };
const conflict = () => Error(t("writing.conflict"));
const message = (e: unknown) => e instanceof Error ? e.message : String(e);

export class WritingSession {
  agentName = "MCP";
  readonly attachments = new Attachments(() => this.live(), () => this.changed(), () => this.memory());
  private paused = false;
  activity?: WritingCall["name"];
  readonly saved: { chapter: string | null; warnings: string[]; images: number; references: number }[] = [];
  draft?: Proposal;
  last?: Receipt;
  private receipts = new Map<string, Receipt>();
  private history: HistoryItem[] = [];
  private busy = false;
  private disposed = false;
  private cancellation = new AbortController();

  readonly collaboration = new Collaboration(() => this.live(), key => this.open(key),
    () => this.changed(), this.cancellation.signal, () => !this.busy && !this.draft && !this.disposed, () => this.agentName);

  constructor(
    private readonly documentId: string,
    private readonly current: () => Editor | null,
    private readonly navigate: (chapter: string) => void,
    private readonly changed: () => void,
    readonly mode: WritingMode = "interactive",
    readonly memory: (value?: string) => Promise<string> = async () => "",
  ) {}

  async health(signal: AbortSignal) {
    return documentHealth(this.live(), AbortSignal.any([this.cancellation.signal, signal]));
  }

  get canUndo() { return this.history.length > 0 && !this.draft && !this.reviewing; }
  get reviewing() { return this.paused; }

  setReview(enabled: boolean) {
    if (this.disposed || this.mode !== "workspace") return false;
    if (this.paused === enabled) return true;
    // Only reads can be in flight while paused. They must not swallow Resume.
    if (enabled && (this.busy || this.draft || this.collaboration.busy || this.collaboration.pending?.action === "checkpoint" || this.collaboration.pending?.note)) return false;
    this.paused = enabled;
    this.changed();
    return true;
  }

  private live() {
    const editor = this.current();
    if (this.disposed || !editor || requireChapter(editor).getDocumentId() !== this.documentId)
      throw Error(t("writing.unavailable"));
    return editor;
  }

  private async open(key: string) {
    const editor = this.live();
    const chapter = requireChapter(editor);
    if (chapter.getChapter() === key) return editor;
    if (!chapter.document.chapters.some(c => c.getChapter() === key && !c.frozen && !c.getVersion()))
      throw Error("Unavailable chapter");
    this.navigate(key);
    for (let i = 0; i < 200 && !this.disposed; i++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const next = this.current();
      if (next && getEditorChapter(next)?.getChapter() === key) return this.live();
    }
    throw Error(t("writing.unavailable"));
  }

  private publish(draft: Proposal, status: Status, error?: string): Receipt {
    draft.error = error;
    draft.status = status;
    const receipt = { draftId: draft.begin.draftId, revision: draft.revision, status, error, warnings: draft.warnings,
      target: this.mode === "workspace" ? "branch" : "active" };
    this.last = receipt;
    this.receipts.set(receipt.draftId, receipt);
    if (status === "accepted" || status === "rejected" || status === "cancelled") {
      this.draft = undefined;
      if ("review" in draft && !draft.editor.isDestroyed && draft.editor.isEditable &&
          !document.activeElement?.closest("input,textarea,[role=dialog]")) draft.editor.view.focus();
    }
    if (!this.disposed) this.changed();
    return receipt;
  }

  discard(reject = false) {
    if (this.draft && this.draft.status !== "applying") {
      if ("review" in this.draft) this.draft.review.close();
      return this.publish(this.draft, reject ? "rejected" : "cancelled");
    }
  }

  dispose() {
    this.disposed = true;
    this.cancellation.abort();
    this.attachments.close();
    this.collaboration.clear();
    if (this.draft && "review" in this.draft && this.draft.status !== "applying") this.draft.review.close();
    this.draft = undefined;
    this.history = [];
    this.receipts.clear();
  }

  private check(draft: Draft) {
    if (this.draft !== draft || this.live() !== draft.editor || !draft.review.current) throw conflict();
  }

  async handle(call: WritingCall): Promise<WritingReply> {
    if (this.disposed) return { error: "Editor disconnected" };
    if (!allowsWritingTool(this.mode, call.name)) return { error: "Tool unavailable in this session" };
    if (call.name === "request_review") return this.setReview(true)
      ? { result: { status: "ready_for_review" } } : { error: "Finish or cancel the active draft first" };
    if (call.name === "get_draft_status")
      return { result: this.receipts.get(call.args.draftId) ?? { status: "unknown" } };
    if (this.collaboration.busy) return { error: "User interaction in progress" };
    if (this.reviewing && !readsDocument(call) && call.name !== "get_changes") return { error: "Writes paused for user review" };
    if (call.name === "evaluate_draft") {
      const receipt = this.receipts.get(call.args.draftId);
      if (receipt?.revision === call.args.revision && ["accepted", "applying"].includes(receipt.status))
        return { result: receipt };
    }
    if (this.busy) return { error: "Editor busy" };
    if (this.collaboration.pending && (call.name === "begin_draft" || call.name === "update_metadata"))
      return { error: "Wait for the user decision before starting a proposal" };
    if (this.draft && (call.name === "manage_comment" || call.name === "create_checkpoint" || call.name === "guide_user"))
      return { error: "Finish the current draft first" };
    this.busy = true;
    this.activity = call.name;
    this.changed();
    try {
      if (this.mode === "workspace" && !readsDocument(call)) await checkWorkspace(this.documentId);
      return { result: await this.execute(call) };
    } catch (cause) {
      return { error: message(cause) };
    } finally {
      this.busy = false;
      this.activity = undefined;
      if (!this.disposed) this.changed();
    }
  }

  private async begin(begin: Begin) {
    const key = requireChapter(this.live()).getChapter();
    const previous = this.receipts.get(begin.draftId);
    if (previous) return previous;
    if (this.draft) throw Error("A draft is active. Check get_draft_status and wait for review or cancel_draft before starting another.");
    const attached = begin.attachmentId ? this.attachments.read(begin.attachmentId) : undefined;
    if (attached && (begin.action !== "selection" || !attached.inline || attached.chapter !== begin.chapter ||
        attached.revision !== begin.revision)) throw Error(t("mcp.stale"));
    if (!attached && begin.action === "selection" && begin.chapter !== key) throw Error(t("writing.selectionChanged"));
    const target = await this.open(begin.chapter);
    const source = target.state.doc;
    const chapter = requireChapter(target);
    const inline = attached ? { from: attached.from, to: attached.to, inline: true } :
      begin.action === "selection" ? selection(target) : undefined;
    const expected = await (inline && !attached ? selectionRevision(source, inline) : chapterRevision(target));
    if (target !== this.live() || chapter !== getEditorChapter(target)) throw Error(t("writing.targetChanged"));
    const doc = target.state.doc;
    if (!attached && inline && (target.state.selection.from !== inline.from || target.state.selection.to !== inline.to))
      throw Error(t("writing.selectionChanged"));
    // Compare structure because a transaction can recreate equal nodes during hashing.
    if (expected !== begin.revision || !doc.eq(source))
      throw Error(t(inline ? "writing.selectionChanged" : "writing.sourceChanged"));
    if (attached) {
      const a = source.resolve(attached.from), b = source.resolve(attached.to);
      if (!a.sameParent(b) || a.parent.type.spec.code || a.parent.type.name === "heading" && a.parent.attrs.level === 1 ||
          JSON.stringify(source.slice(attached.from, attached.to).content.toJSON()) !== JSON.stringify(attached.content))
        throw Error(t("mcp.stale"));
    }
    const range = inline ?? blockRange(doc, chapter, begin);
    const draft = this.draft = { begin, doc, range, editor: target, revision: 0, markdown: "",
      status: "writing", review: new ReviewState(target), resources: new DraftResources(), paragraphIds: [] };
    return this.publish(draft, "writing");
  }

  private async proposeMetadata(begin: MetadataChange) {
    const previous = this.receipts.get(begin.draftId);
    if (previous) return previous;
    if (this.draft) throw Error("Finish the active draft first");
    const editor = this.live();
    const before = metadataOf(await requireChapter(editor).document.get());
    if (await metadataRevision(this.documentId, before) !== begin.metadataRevision)
      throw Error(t("writing.metadataChanged"));
    if (this.live() !== editor) throw conflict();
    const after = patchedMetadata(before, begin.patch);
    if (JSON.stringify(before) === JSON.stringify(after)) throw Error("No change");
    const draft: MetadataDraft = { begin, editor, before, after, revision: 0, status: "review" };
    this.draft = draft;
    return this.publish(draft, "review");
  }

  private remember(item: HistoryItem) {
    this.history.push(item);
    if (this.history.length > 30) this.history.shift();
    return async () => {
      if (this.history[this.history.length - 1] !== item || !this.canUndo || this.busy) throw conflict();
      await this.undo();
    };
  }

  async acceptMetadata(draft: MetadataDraft) {
    if (this.draft !== draft || draft.status !== "review" || this.busy || this.reviewing) return;
    this.busy = true;
    this.publish(draft, "applying");
    try {
      await saveMetadata(this.documentId, draft.before, draft.after, this.mode === "workspace", () => {
        if (this.draft !== draft || this.live() !== draft.editor) throw conflict();
        abortPendingWrite(this.cancellation.signal);
      });
      if (this.disposed) return;
      const undo = this.remember({ metadata: true, before: draft.before, after: draft.after });
      this.saved.push({ chapter: null, warnings: [], images: 0, references: 0 });
      this.publish(draft, "accepted");
      return undo;
    } catch (cause) {
      if (!this.disposed) this.publish(draft, "error", message(cause));
    } finally {
      this.busy = false;
    }
  }

  private async execute(call: Exclude<WritingCall, { name: "get_draft_status" | "request_review" }>) {
    if (call.name === "begin_draft") return this.begin(call.args);
    if (call.name === "update_metadata") return this.proposeMetadata(call.args);
    const editor = this.live();
    const draft = this.draft;
    if (call.name === "guide_user" || call.name === "ask_user" || call.name === "report_progress" ||
        call.name === "manage_comment" || call.name === "list_comments" || call.name === "create_checkpoint")
      return this.collaboration.handle(call);
    if (call.name === "get_changes") return changes(editor, call.args, this.cancellation.signal);
    if (call.name === "inspect_layout") return inspectLayout(editor, call.args, this.cancellation.signal);
    if (call.name === "read_attachment") return this.attachments.read(call.args.id);
    if (readsDocument(call)) {
      const result = await readDocumentTool(editor, call, draft && "resources" in draft ? draft.resources : undefined, this.cancellation.signal);
      if (call.name !== "get_document") return result;
      const preferences = await this.memory();
      this.cancellation.signal.throwIfAborted();
      return { ...result, ...(preferences && { writingPreferences: preferences }), mode: this.mode, version: requireChapter(editor).document.getDocument().branchName ?? null,
        canWrite: this.mode !== "readOnly" && !this.reviewing, autoSave: this.mode === "workspace", reviewing: this.reviewing };
    }
    if (!draft || draft.begin.draftId !== call.args.draftId)
      throw Error("No matching draft. Check get_draft_status and use a fresh draftId for a new proposal.");
    if (draft.revision !== call.args.revision)
      throw Error("Stale draft revision. Check get_draft_status before retrying with the latest numeric revision.");
    if (call.name === "cancel_draft") return this.discard();
    if (!("review" in draft)) {
      if (call.name === "evaluate_draft") return this.receipts.get(draft.begin.draftId);
      throw Error("Metadata drafts have no HTX input. Cancel and propose a new patch.");
    }
    this.check(draft);
    if (draft.status === "review") {
      if (call.name === "evaluate_draft") return this.receipts.get(draft.begin.draftId);
      throw Error("Awaiting user approval. Cancel the draft before starting a different proposal.");
    }
    if (call.name === "evaluate_draft") return this.evaluate(draft);
    if (draft.begin.action === "delete" || draft.begin.action === "move")
      throw Error("This action has no Markdown input");
    let keys: string[] | undefined;
    if (call.name === "import_image" || call.name === "import_references") {
      const data = await writingSnapshot(editor);
      this.check(draft);
      if (call.name === "import_image") await draft.resources.stageImage(call.args.name, call.args.base64, data);
      else keys = draft.resources.stageReferences(call.args.bibtex, data);
      draft.context = undefined;
      this.check(draft);
    } else {
      const next = (call.name === "append_draft" ? draft.markdown : "") + call.args.markdown;
      if (next.length > 500_000) throw Error("Draft exceeds 500000 characters");
      draft.revising = call.name === "update_draft" && !!next && !next.startsWith(draft.markdown);
      if (!next || draft.revising) draft.paragraphIds = [];
      draft.markdown = next;
    }
    draft.preview = undefined;
    draft.warnings = undefined;
    draft.revision++;
    return { ...this.publish(draft, "writing"), keys };
  }

  private async context(draft: Draft) {
    const data = await writingSnapshot(draft.editor);
    this.check(draft);
    return htxContext(data, draft.resources.overlay(data));
  }

  // Stream chunks can split HTX directives, so only parseable revisions reach the preview.
  // Evaluation always reloads resources, even if the stream used a cached context.
  async stream(draft: Draft, revision: number) {
    const context = await (draft.context ??= this.context(draft));
    if (this.draft !== draft || draft.revision !== revision || draft.status !== "writing") return;
    this.check(draft);
    return projectDraft(draft, context);
  }

  private async evaluate(draft: Draft) {
    this.publish(draft, "evaluating");
    try {
      const context = await this.context(draft);
      this.check(draft);
      draft.preview = projectDraft(draft, context);
      draft.context = undefined;
      const abstract = !!chapterGuide(requireChapter(draft.editor)).keywordField;
      const proposed = abstract && draft.preview.range.inline
        ? [draft.preview.state.doc.resolve(draft.preview.range.from).parent.toJSON()]
        : draft.preview.nodes;
      const warnings = writingWarnings(proposed, abstract);
      if (warnings.includes("literalKeywords")) throw Error(t("writing.literalKeywords"));
      draft.warnings = warnings.map(code => t(`writing.${code}`));
      return this.publish(draft, "review");
    } catch (cause) {
      if (this.draft !== draft) throw conflict();
      return this.publish(draft, "error", message(cause));
    }
  }

  previewFailed(draft: Draft, error: string) {
    if (this.draft === draft && draft.status === "review") this.publish(draft, "error", error);
  }

  async accept(approved: Preview) {
    const draft = this.draft;
    if (!draft || !("review" in draft) || draft.preview !== approved || draft.status !== "review" || this.busy) return;
    const { preview, editor, doc } = draft;
    this.busy = true;
    this.publish(draft, "applying");
    try {
      this.check(draft);
      const chapter = requireChapter(editor);
      const before: JSONContent[] = doc.toJSON().content;
      const raw = getEditorChapterBuffer(editor)!.content;
      const original = JSON.stringify(raw) === JSON.stringify(before) ? undefined : raw;
      let tr!: Transaction;
      let ids!: Set<string>;
      await chapter.acceptReview(async () => {
        abortPendingWrite(this.cancellation.signal);
        if (this.mode === "workspace") await checkWorkspace(this.documentId);
        this.check(draft);
        const nodes = await draft.resources.commit(preview.nodes, chapter.getId(), this.documentId,
          () => { this.check(draft); return true; }, this.mode === "workspace");
        this.check(draft);
        tr = prepareChange(editor, preview.range, nodes);
        const content = chapterTrailingContent(editor.schema, tr.doc.toJSON().content ?? []);
        if (content.length > tr.doc.childCount)
          tr.insert(tr.doc.content.size, editor.schema.nodeFromJSON(content[content.length - 1]));
        ids = normalizeTransactionIds(tr, chapter.document.identities?.reserved(chapter.getId()));
        return tr.doc.toJSON().content ?? [];
      });
      // A commit completed before cancellation must also reach the live editor.
      if (editor.isDestroyed) return;
      draft.review.close();
      markReviewSaved(editor, tr.doc, ids);
      editor.view.dispatch(tr);
      const after = editor.state.doc;
      editor.view.dispatch(closeHistory(editor.state.tr));
      const digest = await revision(after.toJSON().content);
      if (this.disposed) return;
      const undo = this.remember({ chapter: chapter.getChapter(), before, original, after: digest });
      this.saved.push({ chapter: chapter.getChapter(), warnings: draft.warnings ?? [], ...draft.resources.saved });
      this.publish(draft, "accepted");
      return undo;
    } catch (cause) {
      if (!this.disposed) this.publish(draft, "error", message(cause));
    } finally {
      if (this.disposed) draft.review.close();
      this.busy = false;
    }
  }

  async undo() {
    const item = this.history[this.history.length - 1];
    if (!item || !this.canUndo || this.busy) return;
    this.busy = true;
    try {
      if ("metadata" in item) {
        await saveMetadata(this.documentId, item.after, item.before, this.mode === "workspace", () => {
          this.live();
        });
        this.history.pop();
        this.saved.pop();
        this.changed();
        return;
      }
      const editor = await this.open(item.chapter);
      const doc = editor.state.doc;
      if (await revision(doc.toJSON().content) !== item.after || this.live() !== editor || !editor.state.doc.eq(doc))
        throw conflict();
      const tr = prepareChange(editor, { from: 0, to: doc.content.size, inline: false }, item.before);
      if (item.original) rememberRestoredSource(editor, tr.doc, item.original);
      editor.view.dispatch(tr);
      editor.view.dispatch(closeHistory(editor.state.tr));
      this.history.pop();
      this.saved.pop();
      this.changed();
    } finally {
      this.busy = false;
    }
  }
}
