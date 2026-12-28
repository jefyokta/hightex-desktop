import type { Chapter } from "../chapter";
import { mergeSectionOptions } from "@/utils/section-options";
import { paginationGeometry, type PaginationOptions } from "@/pagination-engine/options";
import type { SectionGroup } from "@/types/pagination/section-options";

/** The mounted editable chapter root already declares its authoring class. */
export function paginationSection(root: Element | null): SectionGroup {
  return root?.classList.contains("static-chapter")
    ? "introduction"
    : root?.classList.contains("attachment-chapter")
      ? "appendix"
      : "content";
}

export function editorPageGeometry(root: Element, options: PaginationOptions, chapter?: Chapter) {
  const group = paginationSection(root.closest(".page"));
  const format = chapter?.document.getCustomCategoryFormat();
  if (!format?.presentation || !chapter) return paginationGeometry(options, group);
  const key = chapter.getChapter();
  const id = group === "appendix"
    ? "attachment"
    : format.print.front.find((section) => section.content === key)?.id ?? key;
  const section = format.sectionOptions(
    group, id, mergeSectionOptions(options.sections?.[group], options.section),
  );
  return paginationGeometry({ ...options, sections: undefined, section }, group);
}
