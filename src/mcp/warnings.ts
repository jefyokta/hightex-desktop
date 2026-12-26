import type { JSONContent } from "@tiptap/core";
import { textOf } from "@/utils/text-of";

export function writingWarnings(nodes: JSONContent[]) {
  const warnings = new Set<"numberedHeading" | "standaloneTable">();
  const visit = (node: JSONContent, parent?: string) => {
    if (node.type === "heading" && [2, 3].includes(node.attrs?.level) &&
        /^\s*\d{1,2}(?:\.\d{1,2}){1,2}\.?(?:\s|$)/.test(textOf(node)))
      warnings.add("numberedHeading");
    if (node.type === "table" && parent !== "figureTable") warnings.add("standaloneTable");
    node.content?.forEach(child => visit(child, node.type));
  };
  nodes.forEach(node => visit(node));
  return [...warnings];
}
