import type { JSONContent } from "@tiptap/core";

/** Preserve identities and item content when reading lists from older archives. */
export function numberedListNode(node: JSONContent): JSONContent {
  if (node.type !== "bulletList") return node;
  const attrs = { ...node.attrs, start: 1 };
  return { ...node, type: "orderedList", attrs };
}

/** Copy only changed branches. Sessions can still compare against the original draft. */
export function numberedLists(nodes: JSONContent[]): JSONContent[] {
  let result: JSONContent[] | undefined;
  nodes.forEach((node, index) => {
    let next = numberedListNode(node);
    if (node.content) {
      const content = numberedLists(node.content);
      if (content !== node.content) next = { ...next, content };
    }
    if (next !== node) {
      result ??= nodes.slice();
      result[index] = next;
    }
  });
  return result ?? nodes;
}

export function assertSupportedContent(content: unknown): void {
  for (const node of Array.isArray(content)
    ? content
    : content
      ? [content]
      : []) {
    if (!node || typeof node !== "object") continue;
    if ("type" in node && node.type === "blockquote")
      throw new RangeError("Unsupported document node: blockquote");
    if ("content" in node) assertSupportedContent(node.content);
  }
}
