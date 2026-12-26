import type { Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import { needsNodeIdentity, NodeIdentityAllocator } from "./identity";

/** Change node attributes through the current transaction, preserving authored content. */
export function ensureUniqueId(
  editor: Editor,
  reserved?: Pick<ReadonlySet<string>, "has">,
) {
  const transaction = editor.state.tr;
  const ids = normalizeTransactionIds(transaction, reserved);
  if (transaction.docChanged)
    editor.view.dispatch(
      transaction
        .setMeta("nodeIdentity:normalized", true)
        .setMeta("addToHistory", false),
    );
  return ids;
}

export function normalizeTransactionIds(transaction: Transaction, reserved?: Pick<ReadonlySet<string>, "has">) {
  const doc = transaction.doc;
  const existing: string[] = [];
  doc.descendants((node) => {
    if (typeof node.attrs.id === "string") existing.push(node.attrs.id);
  });
  const allocator = new NodeIdentityAllocator(reserved, existing);
  const ids = new Set<string>();
  doc.descendants((node, pos) => {
    if (!needsNodeIdentity(node.attrs)) return;
    const id = allocator.assign(node.type.name, node.attrs.id);
    ids.add(id);
    if (id !== node.attrs.id)
      transaction.setNodeMarkup(pos, undefined, { ...node.attrs, id });
  });
  doc.descendants((node, pos) => {
    if (node.type.name !== "refComponent") return;
    const link = allocator.reference(node.attrs.link);
    if (link && link !== node.attrs.link)
      transaction.setNodeMarkup(pos, undefined, { ...node.attrs, link });
  });
  return ids;
}
