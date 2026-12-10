import type { CategoryTemplates } from "@/document-engine/category";
import type { Document } from "@/editor/document";
import type { DocumentSection, TemplateSection } from "@/types/document-engine";
import { categoryIndexEntries } from "../indexes/document-index";
import { outlineTitle } from "../indexes/outline-title";
import { editorCompositionDefinition } from "./editor-composition";
import { TOABuilder } from "@/compiler/builder/toa-builder";

const indexes = { contents: "toc", tables: "tot", figures: "tof" } as const;

export function hxcStaticSection(id: string, root: HTMLElement): TemplateSection {
  const heading = root.querySelector<HTMLElement>("h1");
  if (heading && !heading.id) heading.id = id;
  return {
    id,
    title: heading?.textContent?.trim() ?? "",
    kind: "template",
    html: root.outerHTML,
    numbering: id === "cover" ? "none" : "roman",
  };
}

/** Bind generated sheet content around the same editable body in both hosts. */
export function hxcChapterComposition(root: HTMLElement, slot: HTMLElement) {
  slot.setAttribute("data-hxc-editor-body", "");
  return editorCompositionDefinition(
    root,
    "[data-hxc-editor-body]",
    slot.previousElementSibling?.matches("h1") ?? false,
  );
}

export function hxcAppendixComposition(presentation: CategoryTemplates, chapter: string) {
  const appendix = presentation.format.print.appendix;
  if (!presentation.format.presentation || appendix.content !== chapter) return;
  const slot = document.createElement("div");
  const { root } = presentation.render(appendix, { content: [slot] });
  // The editable heading owns the visible destination for the appendix.
  const anchor = root.querySelector(`#${CSS.escape(appendix.anchor)}`);
  if (anchor instanceof HTMLElement && anchor.style.display === "none")
    anchor.remove();
  return hxcChapterComposition(root, slot);
}

export function hxcFrontMatter(
  presentation: CategoryTemplates,
  context: Document,
  content: ReadonlyMap<string, HighTexChapter["content"]>,
  abbreviations: readonly { key: string; value: string }[],
): DocumentSection[] {
  const sections = new Map<string, DocumentSection>();
  for (const { id, root, chapter, slot } of presentation.frontSections()) {
    if (chapter && slot) {
      const source = context.chapters.find((entry) => entry.getChapter() === chapter)!;
      sections.set(id, {
        id,
        title: source.title,
        kind: "editor",
        chapter,
        nodes: source.sourceContent(content.get(chapter)),
        className: source.getHtmlClass(),
        numbering: "roman",
        composition: hxcChapterComposition(root, slot),
      });
    } else sections.set(id, hxcStaticSection(id, root));
  }

  for (const { generator, anchor } of presentation.format.print.indexes) {
    const entries = document.createElement("template");
    const rows = generator === "abbreviations"
      ? abbreviations.map((item) => new TOABuilder().createAliasList(item))
      : [entries];
    entries.setAttribute(categoryIndexEntries, "");
    const root = presentation.index(generator, rows);
    const heading = root.querySelector<HTMLElement>(`#${CSS.escape(anchor)}`)!;
    const outline = outlineTitle(heading);
    const section: TemplateSection = {
      id: anchor,
      title: outline.text,
      kind: "template",
      numbering: "roman",
      html: root.outerHTML,
    };
    if (generator !== "abbreviations") {
      section.index = indexes[generator];
      section.indexTemplate = {
        html: section.html,
        heading: { id: anchor, ...outline, number: "", level: 1, kind: "heading", group: "introduction" },
      };
    }
    sections.set(anchor, section);
  }

  const order = presentation.format.frontOrder();
  return order.flatMap((id) => {
    const section = sections.get(id);
    return section ? [section] : [];
  });
}
