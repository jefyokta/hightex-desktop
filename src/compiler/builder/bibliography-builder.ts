import { bibliographyContent, cslBibliographyRows } from "./bibliography-content";
import type { CategoryTemplates } from "@/document-engine/category";
import { formatBibliography } from "@/utils/citation";

export class BibliographyBuilder {
  create(entries: readonly string[], category?: CategoryTemplates) {
    if (!category) return bibliographyContent(entries);
    const rows = document.createElement("template");
    rows.innerHTML = formatBibliography(entries, category.citation());
    const { root } = category.render(category.format.print.bibliography, { entries: Array.from(rows.content.childNodes) });
    return root;
  }

  createCsl(bibliography?: CslBibliography, category?: CategoryTemplates) {
    const rows = cslBibliographyRows(bibliography);
    if (!category) {
      const root = bibliographyContent([]);
      root.lastElementChild!.append(rows);
      return root;
    }
    return category.render(category.format.print.bibliography, {
      entries: Array.from(rows.childNodes),
    }).root;
  }
}
