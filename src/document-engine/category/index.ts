import type { DocumentRenderModel } from "@/types/document-snapshot";
import type { SectionGroup, SectionOptions } from "@/types/pagination/section-options";
import { CategoryArchive } from "./archive";
import { CategoryFieldResolver } from "./fields";
import { CategoryFormatReader } from "./format";
import { CategoryCitationProcessor } from "./citation-processor";
import { CategoryStyles } from "./styles";
import { CategoryTemplates } from "./templates";

export type { CategoryTemplates } from "./templates";

/** One verified category revision shared by the editor, export and catalog. */
export class CategoryFormat {
  static readonly paperAttribute = CategoryStyles.paperAttribute;
  static readonly styleAttribute = CategoryStyles.styleAttribute;

  private readonly citationProcessor?: CategoryCitationProcessor;

  private constructor(private readonly definition: CategoryFormatDefinition) {
    if (definition.cslCitation)
      this.citationProcessor = new CategoryCitationProcessor(definition.cslCitation);
  }

  static async identify(bytes: Uint8Array): Promise<CategoryPackageIdentity> {
    return (await CategoryArchive.read(bytes)).identity;
  }

  static readArchive(bytes: Uint8Array, identity: CategoryPackageIdentity, legacyLayout = false) {
    return CategoryArchive.read(bytes, identity, legacyLayout);
  }

  static fromArchive(archive: CategoryArchive): CategoryFormat {
    return new CategoryFormat(CategoryFormatReader.fromArchive(archive));
  }

  static async read(bytes: Uint8Array, identity: CategoryPackageIdentity, legacyLayout = false) {
    return this.fromArchive(await this.readArchive(bytes, identity, legacyLayout));
  }

  static citationKeys(value: unknown) {
    return CategoryCitationProcessor.keys(value);
  }

  static citationGroup(keys: readonly string[], narrative = false) {
    return CategoryCitationProcessor.group(keys, narrative);
  }

  citationGroups(chapters: Iterable<readonly HighTexChapter["content"][number][]>) {
    return CategoryCitationProcessor.groups(chapters, this.citation.mode === "author-date-csl");
  }

  static resolvedCitation(presentation: CslCitationPresentation | undefined, keys: readonly string[], narrative: boolean) {
    return presentation?.citations.get(this.citationGroup(keys, presentation.mode === "author-date-csl" && narrative));
  }

  get archive() {
    return this.definition.archive;
  }
  get identity() {
    return this.archive.identity;
  }
  get category() {
    return this.definition.category;
  }
  get navigation() {
    return this.definition.navigation;
  }
  get print() {
    return this.definition.print;
  }
  get citation() {
    return this.definition.citation;
  }
  get usesCslCitations() {
    return !!this.citationProcessor;
  }
  get presentation() {
    return this.definition.presentation;
  }

  frontOrder() {
    const { frontMatterOrder, front, indexes } = this.print;
    return frontMatterOrder ?? [...front.map(({ id }) => id), ...indexes.map(({ anchor }) => anchor)];
  }

  printedChapters(data?: CategoryDocumentFields) {
    const { front, chapters, appendix } = this.print;
    const values = data && new CategoryFieldResolver(this.definition, data).resolve();
    const sheets = new Map(front.map((section) => [section.id, section]));
    const editable = this.frontOrder().flatMap((id) => {
      const section = sheets.get(id);
      if (!section?.content || (section.when && values?.[section.when.field] !== section.when.equals))
        return [];
      return [section.content];
    });
    return [...editable, ...chapters, appendix.content];
  }

  resolveCitations(groups: readonly CategoryCitationGroup[], references: ReadonlyMap<string, string>) {
    return this.citationProcessor?.resolve(groups, references);
  }

  documentCitations(
    model: Pick<DocumentRenderModel, "chapters" | "references">,
    data?: CategoryDocumentFields,
  ) {
    if (!this.citationProcessor) return;
    const byId = new Map(model.chapters.map(({ id, content }) => [id, content]));
    const groups = this.citationGroups(this.printedChapters(data).map((id) => byId.get(id) ?? []));
    return this.citationProcessor.resolve(groups, new Map(Object.entries(model.references)));
  }

  sectionOptions(group: SectionGroup, sectionId: string, options?: SectionOptions) {
    return this.presentation?.sectionOptions(group, sectionId, options) ?? options;
  }

  mountStyle(owner: Document) {
    return CategoryStyles.mount(owner, this.presentation);
  }

  templates(
    data: CategoryDocumentFields,
    owner: Document,
    citationRenderer?: CategoryLegacyCitationRenderer,
    options: { editableFields?: boolean } = {},
  ): CategoryTemplates {
    const resolver = new CategoryFieldResolver(this.definition, data);
    const details = resolver.resolveDetails();
    const values = Object.fromEntries(Object.entries(details).map(([key, item]) => [key, item.value]));
    return new CategoryTemplates(
      this,
      values,
      owner,
      citationRenderer,
      details,
      options.editableFields,
      data.print.watermarked === true ? data.profile.picture : undefined,
    );
  }
}
