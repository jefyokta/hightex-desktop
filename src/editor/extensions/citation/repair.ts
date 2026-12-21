import { closeHistory } from "@tiptap/pm/history";
import type { Node } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { isManualCitation } from "@/utils/citation-keys";

export interface CitationLocation {
  from: number;
  index: number;
  size: number;
}

function visitCitations(doc: Node, visit: (keys: string[], from: number) => void) {
  doc.descendants((node, from) => {
    if (node.type.name !== "cite" || isManualCitation(node.attrs.manual)) return;
    const value: unknown = node.attrs.cite;
    if (typeof value === "string") visit(value.split("|").filter(Boolean), from);
  });
}

/** Positions are only valid in the immutable chapter used to build this index. */
export function chapterCitationLocations(doc: Node) {
  const locations = new Map<string, CitationLocation[]>();
  visitCitations(doc, (keys, from) => {
    keys.forEach((key, index) => {
      if (keys.indexOf(key) !== index) return;
      const entries = locations.get(key) ?? [];
      entries.push({ from, index, size: keys.length });
      locations.set(key, entries);
    });
  });
  return locations;
}

export function replaceCitationKeys(keys: readonly string[], replacements: ReadonlyMap<string, string>) {
  return [...new Set(keys.map(key => replacements.get(key) ?? key))].join("|");
}

/** Check every source and target before constructing a single undoable edit. */
export function citationRepairTransaction(
  state: EditorState,
  original: Node,
  replacements: ReadonlyMap<string, CiteRecord>,
  records: readonly CiteRecord[],
) {
  if (state.doc !== original || !replacements.size) return;
  const available = new Map(records.map(record => [record.key, record.bib]));
  const keys = new Map<string, string>();
  for (const [source, target] of replacements) {
    if (available.has(source) || !target.key || target.key.includes("|") ||
        available.get(target.key) !== target.bib) return;
    keys.set(source, target.key);
  }
  const tr = closeHistory(state.tr);
  visitCitations(original, (group, from) => {
    if (group.some(key => keys.has(key)))
      tr.setNodeAttribute(from, "cite", replaceCitationKeys(group, keys));
  });
  return tr.docChanged ? tr : undefined;
}
