/** Archived abstracts use language codes. Revision suffixes belong to stored history. */
export function archiveChapterId(id: string) {
  return id === "id" ? "abstract" : id === "en" ? "abstract-en" : id;
}

export function authoredChapterIds(chapters: readonly { id: string; content: readonly unknown[] }[]) {
  return chapters
    .filter(({ id, content }) => content.length > 0 && !id.includes("."))
    .map(({ id }) => archiveChapterId(id));
}

// Extensions supported by the desktop editor and snapshot viewer.
export const supportedNodes = new Set([
  "doc",
  "text",
  "paragraph",
  "heading",
  "hardBreak",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "image",
  "imageFigure",
  "figure",
  "figcaption",
  "figureTable",
  "table",
  "tableRow",
  "tableCell",
  "tableHeader",
  "grid",
  "gridRow",
  "gridCell",
  "mathInline",
  "blockMath",
  "cite",
  "variable",
  "refComponent",
  "ref",
  "dots",
]);
export const supportedMarks = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "subscript",
  "superscript",
  "note",
  "link",
]);
