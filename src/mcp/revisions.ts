import type { Editor } from "@tiptap/core";
import type { WritingCall } from "../../shared/writing";
import { captureDocumentArchive, flushDocumentChanges } from "@/editor/document/files/archive";
import { documentRecoveries } from "@/editor/document/files/recoveries";
import { requireChapter } from "@/editor/htx";
import { compareDocumentModels, comparisonSource } from "@/editor/storage/document-comparison";
import { matchesParent } from "@/editor/storage/document-branches";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Exporter } from "@/utils/htx/exporter";
import { portion } from "./inspection";
import { checkWorkspace } from "./workspace";

export async function checkpoint(editor: Editor, signal: AbortSignal) {
  const chapter = requireChapter(editor);
  const id = chapter.getDocumentId();
  const { buffer, document } = await captureDocumentArchive(id, editor, chapter);
  await checkWorkspace(id);
  signal.throwIfAborted();
  const saved = await documentRecoveries.preserve(document, buffer, signal);
  return saved.id;
}

export async function changes(editor: Editor, args: Extract<WritingCall, {name: "get_changes"}>["args"], signal: AbortSignal) {
  const chapter = requireChapter(editor);
  const id = chapter.getDocumentId();
  const branch = await checkWorkspace(id);
  const copies = await documentRecoveries.list(id);
  signal.throwIfAborted();
  const history = copies.map(c => ({ id: c.id, createdAt: c.recovery.createdAt }));
  if (args.view === "history") return portion(history, args);
  const select = (key: string | undefined, fallback: string) => {
    if (key === undefined) return fallback;
    if (!copies.some(c => c.id === key)) throw Error("Unknown recovery point");
    return key;
  };
  const left = select(args.before, branch.parentId!);
  const right = select(args.after, id);
  await flushDocumentChanges(id, editor, chapter);
  signal.throwIfAborted();
  const [source, target] = await Promise.all([comparisonSource(left), comparisonSource(right)]);
  const comparison = await compareDocumentModels(source.model, target.model);
  const conflict = !args.before && !await matchesParent(await new Exporter(left).buildExport(), branch, HighTexDB.getInstance());
  signal.throwIfAborted();
  // Never return parent or recovery content, profile fields, file paths or binary assets.
  const allowed = new Set(chapter.document.chapters.filter(c => !c.frozen && !c.getVersion()).map(c => c.getChapter()));
  const entries = comparison.sections.filter(s => s.key === "chapters" || s.key === "document")
    .flatMap(section => section.entries.filter(e => section.key === "document" || allowed.has(e.key))
      .map(e => ({ section: section.key, key: e.key, status: e.status, textUnchanged: e.textUnchanged,
        beforeLength: e.beforeText?.length, afterLength: e.afterText?.length })));
  const counts = { added: 0, removed: 0, modified: 0 };
  for (const item of entries) counts[item.status]++;
  return { scope: "saved editable chapters and metadata", conflict, counts,
    ...portion(args.view === "summary" ? entries.map(({ section, key, status }) => ({ section, key, status })) : entries, args) };
}
