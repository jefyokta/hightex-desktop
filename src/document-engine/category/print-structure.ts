import type { CategoryArchive } from "./archive";
import type { SectionGroup } from "@/types/pagination/section-options";
import { CategoryPackageError } from "@/exception/category-package-error";

export interface CategoryPrintStructure {
  chapters: CategoryFormatDefinition["category"]["chapters"];
  sectionGroups: Map<string, SectionGroup>;
}

export class CategoryPrintContract {
  constructor(
    private readonly pkg: CategoryArchive,
    private readonly format: CategoryFormatConfig,
    private readonly settings: Pick<CategoryFormatDefinition, "fields" | "values">,
    private readonly entrypoint: string,
  ) {}

  read(): CategoryPrintStructure {
    const { print, navigation } = this.format;
    const entries = new Map(navigation.map((entry) => [entry.id, entry]));
    if (entries.size !== navigation.length)
      throw new CategoryPackageError(this.entrypoint, "duplicate navigation ID");

    const chapters = print.chapters.map((chapter) => {
      const entry = entries.get(chapter);
      if (entry?.editor !== "chapter")
        throw new CategoryPackageError(this.entrypoint, `unknown print chapter ${chapter}`);
      return { chapter, title: entry.title };
    });

    if (entries.get(print.appendix.content)?.editor !== "appendix")
      throw new CategoryPackageError(this.entrypoint, "appendix does not have an editable source");

    this.validateRequiredSections();
    const frontIds = this.validateFrontMatter(entries);
    this.validateTemplates();

    const sectionGroups = new Map<string, SectionGroup>();
    for (const id of frontIds) this.addGroup(sectionGroups, id, "introduction");
    for (const id of print.chapters) this.addGroup(sectionGroups, id, "content");
    this.addGroup(sectionGroups, "bibliography", "content");
    this.addGroup(sectionGroups, "attachment", "appendix");
    this.addGroup(sectionGroups, "cv", "content");

    return { chapters, sectionGroups };
  }

  private validateRequiredSections() {
    const { print } = this.format;
    const indexAnchors = new Map(print.indexes.map(({ generator, anchor }) => [generator, anchor]));
    if (print.indexes.length !== 4 || indexAnchors.get("contents") !== "toc" ||
        indexAnchors.get("tables") !== "tot" || indexAnchors.get("figures") !== "tof" ||
        indexAnchors.get("abbreviations") !== "toa" || print.bibliography.anchor !== "biblio" ||
        print.appendix.anchor !== "attachment" || print.afterPagination.length !== 1)
      throw new CategoryPackageError(this.entrypoint, "missing a production print section or its anchor");
  }

  private validateFrontMatter(entries: Map<string, CategoryNavigation>) {
    const { print } = this.format;
    const frontIds = [...print.front.map(({ id }) => id), ...print.indexes.map(({ anchor }) => anchor)];
    const frontEntries = new Set(frontIds);
    if (frontEntries.size !== frontIds.length)
      throw new CategoryPackageError(this.entrypoint, "duplicate front-matter ID");
    if (print.frontMatterOrder && (print.frontMatterOrder.length !== frontIds.length ||
        print.frontMatterOrder.some((id) => !frontEntries.has(id))))
      throw new CategoryPackageError(this.entrypoint, "frontMatterOrder must reference every front section and index");

    const frontSources = new Set<string>();
    for (const item of print.front) {
      if (item.content && entries.get(item.content)?.editor !== "front-matter")
        throw new CategoryPackageError(this.entrypoint, `unknown front-matter source ${item.content}`);
      if (item.content) {
        if (frontSources.has(item.content))
          throw new CategoryPackageError(this.entrypoint, `duplicate editable front-matter source ${item.content}`);
        frontSources.add(item.content);
      }
      if (item.when && this.settings.fields[item.when.field]?.type !== "boolean")
        throw new CategoryPackageError(this.entrypoint, `unknown condition ${item.when.field}`);
    }

    return frontIds;
  }

  private validateTemplates() {
    const { print } = this.format;
    for (const item of [...print.front, ...print.indexes, print.bibliography, print.appendix, ...print.afterPagination]) {
      this.pkg.text(item.template);
      for (const entry of item.cases ?? []) {
        if (this.settings.fields[entry.when.field]?.type !== "boolean")
          throw new CategoryPackageError(this.entrypoint, `unknown condition ${entry.when.field}`);
        this.pkg.text(entry.template);
      }
    }
    for (const style of print.styles) this.pkg.text(style);
  }

  private addGroup(groups: Map<string, SectionGroup>, id: string, role: SectionGroup) {
    if (groups.has(id))
      throw new CategoryPackageError(this.entrypoint, `duplicate section ID ${id}`);
    groups.set(id, role);
  }
}
