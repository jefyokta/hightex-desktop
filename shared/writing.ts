import { z } from "zod";

const id = z.string().min(1).max(128);
const index = z.number().int().nonnegative();
const draft = { draftId: id };
const version = { ...draft, revision: index };
const text = z.string().max(500_000);
export const writingModes = ["readOnly", "interactive", "workspace"] as const;
export type WritingMode = typeof writingModes[number];

const documentTools = {
  get_document: ["Get the authorized document and editable chapter keys. Before drafting, read get_writing_guide once.", z.strictObject({})],
  read_chapter: ["Read a chapter as HTX Markdown and get its revision and zero-based block indexes.", z.strictObject({ chapter: id })],
  read_selection: ["Read the current cursor or selection and its revision.", z.strictObject({})],
  search_document: ["Search authored text in the open document.", z.strictObject({ query: z.string().trim().min(1).max(256) })],
  list_references: ["List citation keys and BibTeX in this document or draft. Verify claims against the source text separately.", z.strictObject({})],
  list_images: ["List available local @image names.", z.strictObject({})],
} as const;

const draftTools = {
  begin_draft: ["Start one draft with a fresh draftId. Copy the exact revision from read_selection for action selection, or from read_chapter for every other action. Automatically opens the chapter. Block range [start,end), zero-based. Omit both to append. Move uses destination before removal.", z.strictObject({
    ...draft, chapter: id, revision: id,
    action: z.enum(["insert", "replace", "delete", "move", "selection"]),
    start: index.optional(), end: index.optional(), destination: index.optional(),
  })],
  append_draft: ["HighTex numbers headings. Use @figure with @caption before @table for numbered tables. Stream only the next HTX chunk, including separating whitespace. Prefer whole sentences or complete directive blocks. Use the returned draft revision for the next call.", z.strictObject({ ...version, markdown: text.min(1) })],
  update_draft: ["Replace draft Markdown after a correction. Requires re-evaluation.", z.strictObject({ ...version, markdown: text })],
  import_references: ["Stage BibTeX for this draft. Cite the returned keys. Stored only on acceptance.", z.strictObject({ ...version, bibtex: text.min(1) })],
  import_image: ["Stage PNG, JPEG or WebP bytes as base64. Use @image(name). No paths or URLs.", z.strictObject({
    ...version, name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}$/),
    base64: z.string().min(4).max(6_000_000).base64(),
  })],
  evaluate_draft: ["Validate the draft and inspect warnings about numbering or standalone tables. Only the user can accept in Desktop. Check status later.", z.strictObject(version)],
  get_draft_status: ["Get draft revision and status including acceptance, rejection or cancellation.", z.strictObject(draft)],
  cancel_draft: ["Discard the pending draft and staged assets.", z.strictObject(version)],
} as const;

export const writingTools = {
  ...documentTools, ...draftTools,
  request_review: ["Finish the workspace revision and pause writes until the user resumes.", z.strictObject({})],
} as const;

export function allowsWritingTool(mode: WritingMode, name: keyof typeof writingTools) {
  if (name === "request_review") return mode === "workspace";
  return mode !== "readOnly" || Object.prototype.hasOwnProperty.call(documentTools, name);
}

export type WritingCall = {
  [K in keyof typeof writingTools]: { name: K; args: z.infer<(typeof writingTools)[K][1]> };
}[keyof typeof writingTools];

export type ReadCall = Extract<WritingCall, {name: keyof typeof documentTools}>;
export function readsDocument(call: WritingCall): call is ReadCall {
  return Object.prototype.hasOwnProperty.call(documentTools, call.name);
}

export type WritingReply = { result: unknown } | { error: string };
export type WritingConnection = { url: string; token: string; session: string };

declare global {
  interface Window {
    writing: import("./writing-chat").WritingChatAPI & {
      start(documentId: string, mode?: WritingMode): Promise<WritingConnection>;
      stop(session: string): Promise<void>;
      listen(fn: (session: string, call: WritingCall) => Promise<WritingReply>): () => void;
    };
  }
}
