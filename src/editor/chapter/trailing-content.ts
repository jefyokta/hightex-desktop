import type { JSONContent } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";

/** Prepare the trailing block before live initialization or immutable ID allocation. */
export function chapterTrailingContent(
  schema: Schema,
  content: readonly JSONContent[],
): JSONContent[] {
  // StarterKit's TrailingNode uses this schema default, with paragraph as fallback.
  // Keep its editing behavior; read-only consumers need the same source without plugins.
  const trailing =
    schema.topNodeType.contentMatch.defaultType ?? schema.nodes.paragraph;
  return trailing && content[content.length - 1]?.type !== trailing.name
    ? [...content, { type: trailing.name }]
    : [...content];
}
