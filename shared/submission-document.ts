export type SubmissionDocumentProblem = "title" | "name" | "nim" | "content";

/** Existing submission requirements; scanner findings are separate and advisory. */
export function submissionDocumentProblems(input: {
  title?: string;
  profile?: { name?: string; nim?: string };
  chapters: readonly { content: unknown }[];
}): SubmissionDocumentProblem[] {
  const hasContent = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.some(hasContent);
    if (!value || typeof value !== "object") return false;
    const node = value as { text?: string; type?: string; content?: unknown };
    return Boolean(
      node.text?.trim() ||
      ["image", "blockMath", "mathInline"].includes(node.type ?? "") ||
      hasContent(node.content),
    );
  };
  const problems: SubmissionDocumentProblem[] = [];
  if (!input.title?.trim()) problems.push("title");
  if (!input.profile?.name?.trim()) problems.push("name");
  if (!input.profile?.nim?.trim()) problems.push("nim");
  if (!input.chapters.some((chapter) => hasContent(chapter.content)))
    problems.push("content");
  return problems;
}
