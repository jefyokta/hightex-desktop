import { t, type LocaleKey } from "@/utils/lang";

const labels: Record<string, LocaleKey> = {
  "article-journal": "citation.viewer.types.article",
  "article-magazine": "citation.viewer.types.article",
  "article-newspaper": "citation.viewer.types.article",
  article: "citation.viewer.types.article",
  book: "citation.viewer.types.book",
  chapter: "citation.viewer.types.chapter",
  "paper-conference": "citation.viewer.types.conference",
  thesis: "citation.viewer.types.thesis",
  report: "citation.viewer.types.report",
  webpage: "citation.viewer.types.webpage",
  dataset: "citation.viewer.types.dataset",
};

export function referenceTypeLabel(type: string) {
  return t(labels[type] ?? "citation.viewer.types.reference");
}

export function ReferenceType({ type }: { type: string }) {
  return <span>{referenceTypeLabel(type)}</span>;
}
