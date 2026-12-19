import { keywordLanguage } from "@/document-engine/category/fields";
import { Chapter } from "@/editor/chapter/chapter";
import { resolveDocumentProfile } from "@/utils/document-profile";
import type { Document } from ".";

export class CategoryEditorNavigation {
  private static readonly viewPrefix = "~";
  private static readonly cache = new WeakMap<Document, {
    data: HighTexDocument;
    format: NonNullable<Document["categoryFormat"]>;
    chapters: Chapter[];
    keywordRoutes: Partial<Record<keyof Keywords, string>>;
  }>();

  static keywordRoutes(owner: Document): Partial<Record<keyof Keywords, string>> {
    if (!owner.getCustomCategoryFormat()) return { indonesian: "abstract", english: "abstract-en" };
    this.chapters(owner);
    return this.cache.get(owner)?.keywordRoutes ?? {};
  }

  static sheetId(chapter: Chapter) {
    if (!chapter.frozen) return;
    const key = chapter.getChapter();
    if (key.startsWith(this.viewPrefix)) return key.slice(this.viewPrefix.length);
    const format = chapter.document.categoryFormat;
    const editor = format?.navigation.find(({ id }) => id === key)?.editor;
    if (editor === "cv") return "cv";
    if (editor === "abbreviations")
      return format?.print.indexes.find(({ generator }) => generator === "abbreviations")?.anchor;
  }

  /** List printed sheets without creating stored chapters for generated content. */
  static chapters(owner: Document): Chapter[] {
    const format = owner.categoryFormat;
    if (!format) return owner.chapters;
    const data = owner.getDocument();
    const previous = this.cache.get(owner);
    if (previous?.data === data && previous.format === format) return previous.chapters;
    const byChapter = new Map(owner.chapters.map((chapter) => [chapter.getChapter(), chapter]));
    const bySection = new Map<string, Chapter>();
    const keywordRoutes: Partial<Record<keyof Keywords, string>> = {};
    const aliases = format.navigation.find(({ editor }) => editor === "abbreviations");
    const cv = format.navigation.find(({ editor }) => editor === "cv");
    const add = (id: string, title: string, route?: string) => {
      bySection.set(id, new Chapter({
        chapter: route ?? this.viewPrefix + id,
        documentId: owner.id,
        document: owner,
        version: owner.getVersion() ?? undefined,
        frozen: true,
        isolated: true,
      }).setTitle(title || id));
    };
    const presentation = format.templates({
      document: data,
      profile: resolveDocumentProfile(data),
      print: { inFrame: false },
    }, document, undefined, { editableFields: true });
    try {
      for (const { id, chapter, root } of presentation.frontSections(undefined, true)) {
        const existing = chapter && byChapter.get(chapter);
        if (existing) bySection.set(id, existing);
        else add(id, id === "cover" ? "Sampul" : root.querySelector("h1")?.textContent?.trim() ?? "");
        for (const field of root.querySelectorAll<HTMLElement>("[data-hxc-source]")) {
          const language = keywordLanguage(field.dataset.hxcSource!);
          if (language) keywordRoutes[language] ??= bySection.get(id)!.getChapter();
        }
      }
      for (const { generator, anchor } of format.print.indexes) {
        const root = presentation.index(generator, []);
        const route = generator === "abbreviations" ? aliases : undefined;
        add(anchor, root.querySelector(`#${CSS.escape(anchor)}`)?.textContent?.trim() || route?.title || "", route?.id);
      }
      const bibliography = presentation.render(format.print.bibliography, { entries: [] }).root;
      add("bibliography", bibliography.querySelector("h1")?.textContent?.trim() ?? "DAFTAR PUSTAKA");
      for (const template of format.print.afterPagination) {
        const { root } = presentation.render(template, { profileCv: [], profilePicture: [] });
        add(template.generator, root.querySelector("h1")?.textContent?.trim() || cv?.title || "DAFTAR RIWAYAT HIDUP", cv?.id);
      }
      const order = [
        ...format.frontOrder(),
        ...format.print.chapters,
        "bibliography",
        format.print.appendix.content,
        ...format.print.afterPagination.map(({ generator }) => generator),
      ];
      const chapters = order.flatMap((id) => bySection.get(id) ?? byChapter.get(id) ?? []);
      const routes = new Set(chapters.map((chapter) => chapter.getChapter()));
      chapters.push(...owner.chapters.filter((chapter) => !routes.has(chapter.getChapter())));
      this.cache.set(owner, { data, format, chapters, keywordRoutes });
      return chapters;
    } finally {
      presentation.dispose();
    }
  }
}
