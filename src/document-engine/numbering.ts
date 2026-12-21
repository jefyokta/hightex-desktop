import { formatPageNumber } from "@/utils/page-number";
import { sectionGroup } from "@/utils/section-options";
import { Counter } from "tjsn-parser";
import type {
  DocumentSection,
  DocumentSectionSlot,
  EditorSection,
  PageSection,
} from "@/types/document-engine";
import { pageTargets } from "./page-content";
import { AppendixPageLabels } from "./appendix-page-labels";

/** Only preceding sections on the same counter can shift a body chapter's labels. */
export function bodyNumberingChapters(
  sections: readonly DocumentSection[],
  chapter: string,
) {
  const body: EditorSection[] = [];
  for (const section of sections) {
    if (section.numbering === "arabic") {
      if (section.kind !== "editor") return;
      body.push(section);
    }
    if (section.kind === "editor" && section.chapter === chapter)
      return section.numbering === "arabic" ? body : undefined;
  }
}

export interface CountedChapter {
  definition: EditorSection;
  pageCount: number;
  rendered?: never;
}

/** Physical offsets and link targets require full composition. Only expose the footer. */
export function bodyChapterLabels(chapters: readonly CountedChapter[]) {
  const { metadata } = numberSections(chapters);
  return metadata[metadata.length - 1].labels;
}

/** Document offsets and labels never change a section's internal page breaks. */
export function numberDocument(sections: readonly DocumentSectionSlot[]) {
  return numberSections(sections);
}

function numberSections(sections: readonly (DocumentSectionSlot | CountedChapter)[]) {
  const metadata: PageSection[] = [],
    targets = new Map<string, string>();
  let physical = 1,
    roman = 1,
    arabic = 1,
    appendix = 0,
    appendixPage = 0;
  for (const slot of sections) {
    const { definition, rendered } = slot;
    const count = "pageCount" in slot ? slot.pageCount : rendered?.pages.length;
    if (count === undefined && !(definition.kind === "template" && definition.index))
      throw Error(`Content section has not been rendered: ${definition.id}`);
    // An unmeasured index starts with one provisional page. Subsequent passes
    // use its actual page count, without rendering a throwaway placeholder.
    const pages = count ?? 1;
    const section: PageSection = {
      id: definition.id,
      firstPage: physical,
      pages,
      labels: [],
    };
    const format =
      definition.options?.pageNumber?.format ??
      (sectionGroup(definition) === "introduction" ? "roman-lower" : "decimal");
    const configured = definition.kind === "editor" && definition.appendixPages
      ? new AppendixPageLabels(definition.appendixPages, arabic - 1, format)
      : undefined;
    for (let index = 0; index < pages; index++) {
      const page = rendered?.pages[index];
      let label = "";
      let footer: string | undefined;
      switch (definition.numbering) {
        case "roman":
          label = formatPageNumber(roman++, format);
          break;
        case "arabic":
          label = formatPageNumber(arabic++, format);
          break;
        case "appendix":
          if (configured) {
            const result = configured.next(page ? pageTargets(page).filter((node) => node.matches("h1[id]")).map((node) => node.id) : []);
            label = result.label;
            footer = result.footer;
            break;
          }
          if (
            page &&
            pageTargets(page).some((node) => node.matches("h1[id]"))
          ) {
            appendix++;
            appendixPage = 0;
          }
          label = `${Counter.getAlpha(Math.max(1, appendix))} - ${formatPageNumber(++appendixPage, format)}`;
          break;
        case "none":
          if (definition.id === "cover") roman++;
          break;
      }
      if (definition.options?.pageNumber?.visible === false) footer = "";
      section.labels.push(footer ?? label);
      const documentPage = physical++;
      if (!page) continue;
      page.element.dataset.documentSection = definition.id;
      page.element.dataset.documentGroup = sectionGroup(definition);
      page.element.dataset.documentPage = String(documentPage);
      page.element.dataset.pageLabel = label;
      if (footer !== undefined) page.element.dataset.pageFooter = footer;
      for (const node of pageTargets(page)) {
        if (!targets.has(node.id)) targets.set(node.id, label);
      }
    }
    metadata.push(section);
  }
  return { metadata, targets };
}
