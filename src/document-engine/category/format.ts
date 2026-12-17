import Ajv from "ajv/dist/2020.js";
import schema from "../../../shared/category-format.schema.json";
import type { CategoryArchive } from "./archive";
import { CategoryCitationProcessor } from "./citation-processor";
import { CategoryFieldResolver } from "./fields";
import type { SectionGroup } from "@/types/pagination/section-options";
import { CategoryPresentation } from "./presentation";
import { CategoryPackageError } from "@/exception/category-package-error";

const ajv = new Ajv({ allErrors: true });
ajv.addSchema(schema);
const validateFormat = ajv.compile<CategoryFormatConfig>({ $ref: `${schema.$id}#/$defs/format` });
const validateSettings = ajv.compile<Pick<CategoryFormatDefinition, "fields" | "values">>({
  $ref: `${schema.$id}#/$defs/settings`,
});
const validatePresentation = ajv.compile<CategoryPresentationDefinition>({
  $ref: `${schema.$id}#/$defs/presentation`,
});

export class CategoryDefinition {
  private static readCslProfile(pkg: CategoryArchive, citation: CategoryCslCitationConfig): CslCitationProfile {
    const locale = pkg.text(citation.locale);
    const fallbackLocale = pkg.text(citation.fallbackLocale);
    const language = /<locale\b[^>]*\bxml:lang=["']([a-zA-Z-]+)["']/.exec(locale)?.[1];
    if (!language)
      throw new CategoryPackageError(citation.locale, "CSL locale requires xml:lang");
    if (!/<locale\b/.test(fallbackLocale))
      throw new CategoryPackageError(citation.fallbackLocale, "expected a CSL locale");
    const style = pkg.text(citation.style);
    const profile = { mode: citation.mode, style, locale, fallbackLocale, language };
    const keys = ["alpha", "beta", "gamma"];
    const refs = new Map(keys.map((key) => [key, `@book{${key},author={Example, A},title={${key}},year={2024}}`]));
    try {
      if (citation.mode === "author-date-csl") {
        let definition = style;
        for (let previous = ""; definition !== previous;) {
          previous = definition;
          let stripped = "";
          for (let index = 0; ; ) {
            const start = definition.indexOf("<!--", index);
            const end = start === -1 ? -1 : definition.indexOf("-->", start + 4);
            if (end === -1) {
              stripped += definition.slice(index);
              break;
            }
            stripped += definition.slice(index, start);
            index = end + 3;
          }
          definition = stripped;
        }
        if (!/<style\b[^>]*\sclass\s*=\s*["']in-text["']/.test(definition) ||
            /\s(?:position|et-al-subsequent-min|et-al-subsequent-use-first)\s*=/.test(definition))
          throw Error("Use an in-text author-date style with position-independent citations");
      }
      const groups = [{ keys: ["beta"] }, { keys }, { keys: ["alpha"], narrative: true }];
      const rendered = new CategoryCitationProcessor(profile).resolve(groups, refs);
      if (Array.from(rendered.citations.values()).some(({ missing }) => missing.length))
        throw Error("CSL style hid sample citations");
      if (citation.mode === "author-date-csl") {
        const labels = Array.from(rendered.citations.values());
        const entries = rendered.bibliography?.anchors ?? [];
        if (labels.some(({ tokens }) => !tokens.some(({ text }) => /\p{L}/u.test(text))) ||
            entries.length !== keys.length || new Set(entries).size !== keys.length)
          throw Error("Author-date CSL requires author labels and a bibliography entry per sample reference");
      }
    } catch (cause) {
      throw new CategoryPackageError(citation.style, "CSL style cannot render the sample references", cause);
    }
    return profile;
  }

  private static readJson(pkg: CategoryArchive, path: string): unknown {
    const text = pkg.text(path);
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new CategoryPackageError(path, "invalid JSON", cause);
    }
  }

  static read(pkg: CategoryArchive): CategoryFormatDefinition {
    const { entrypoint } = pkg.manifest;
    if (entrypoint !== "format.json")
      throw new CategoryPackageError("manifest.json", "entrypoint must be format.json");
    const format = this.readJson(pkg, entrypoint);
    if (!validateFormat(format))
      throw new CategoryPackageError(entrypoint, ajv.errorsText(validateFormat.errors));
    const settings = this.readJson(pkg, format.settings);
    if (!validateSettings(settings))
      throw new CategoryPackageError(format.settings, ajv.errorsText(validateSettings.errors));
    for (const [key, field] of Object.entries(settings.fields)) {
      const unsupported = field.from.find((path) => !CategoryFieldResolver.supportsSource(path));
      if (unsupported)
        throw new CategoryPackageError(format.settings, `Field ${key} uses an unsupported binding source: ${unsupported}`);
    }
    const { print, navigation, citation } = format;
    const entries = new Map(navigation.map((entry) => [entry.id, entry]));
    if (entries.size !== navigation.length)
      throw new CategoryPackageError(entrypoint, "duplicate navigation ID");
    const chapters = print.chapters.map((chapter) => {
      const entry = entries.get(chapter);
      if (entry?.editor !== "chapter")
        throw new CategoryPackageError(entrypoint, `unknown print chapter ${chapter}`);
      return { chapter, title: entry.title };
    });
    if (entries.get(print.appendix.content)?.editor !== "appendix")
      throw new CategoryPackageError(entrypoint, "appendix does not have an editable source");
    const indexAnchors = new Map(print.indexes.map(({ generator, anchor }) => [generator, anchor]));
    if (print.indexes.length !== 4 || indexAnchors.get("contents") !== "toc" ||
        indexAnchors.get("tables") !== "tot" || indexAnchors.get("figures") !== "tof" ||
        indexAnchors.get("abbreviations") !== "toa" || print.bibliography.anchor !== "biblio" ||
        print.appendix.anchor !== "attachment" || print.afterPagination.length !== 1)
      throw new CategoryPackageError(entrypoint, "missing a production print section or its anchor");
    const frontIds = [...print.front.map(({ id }) => id), ...print.indexes.map(({ anchor }) => anchor)];
    const frontEntries = new Set(frontIds);
    if (frontEntries.size !== frontIds.length)
      throw new CategoryPackageError(entrypoint, "duplicate front-matter ID");
    if (print.frontMatterOrder && (print.frontMatterOrder.length !== frontIds.length ||
        print.frontMatterOrder.some((id) => !frontEntries.has(id))))
      throw new CategoryPackageError(entrypoint, "frontMatterOrder must reference every front section and index");
    const frontSources = new Set<string>();
    for (const item of print.front) {
      if (item.content && entries.get(item.content)?.editor !== "front-matter")
        throw new CategoryPackageError(entrypoint, `unknown front-matter source ${item.content}`);
      if (item.content) {
        if (frontSources.has(item.content))
          throw new CategoryPackageError(entrypoint, `duplicate editable front-matter source ${item.content}`);
        frontSources.add(item.content);
      }
      if (item.when && settings.fields[item.when.field]?.type !== "boolean")
        throw new CategoryPackageError(entrypoint, `unknown condition ${item.when.field}`);
    }
    for (const item of [...print.front, ...print.indexes, print.bibliography, print.appendix, ...print.afterPagination]) {
      pkg.text(item.template);
      for (const entry of item.cases ?? []) {
        if (settings.fields[entry.when.field]?.type !== "boolean")
          throw new CategoryPackageError(entrypoint, `unknown condition ${entry.when.field}`);
        pkg.text(entry.template);
      }
    }
    for (const path of print.styles) pkg.text(path);
    const groups = new Map<string, SectionGroup>();
    const group = (id: string, role: SectionGroup) => {
      if (groups.has(id)) throw new CategoryPackageError(entrypoint, `duplicate section ID ${id}`);
      groups.set(id, role);
    };
    for (const id of frontIds) group(id, "introduction");
    for (const id of print.chapters) group(id, "content");
    group("bibliography", "content");
    group("attachment", "appendix");
    group("cv", "content");
    let presentation: CategoryPresentation | undefined;
    if (format.presentation) {
      const source = this.readJson(pkg, format.presentation);
      if (!validatePresentation(source))
        throw new CategoryPackageError(format.presentation, ajv.errorsText(validatePresentation.errors));
      presentation = CategoryPresentation.read(pkg, format.presentation, source, groups);
    }
    let cslCitation: CslCitationProfile | undefined;
    if ("locale" in citation) cslCitation = this.readCslProfile(pkg, citation);
    else for (const path of [citation.style, ...Object.values(citation.locales)]) pkg.text(path);
    return {
      category: {
        id: pkg.manifest.categoryId,
        name: format.name,
        variant: format.variant,
        min: format.minimumDocument,
        chapters,
        ...(format.description !== undefined && { description: format.description }),
        ...(format.academicScope && { academicScope: format.academicScope }),
      },
      navigation,
      print,
      citation,
      cslCitation,
      presentation,
      fields: settings.fields,
      values: settings.values,
      archive: pkg,
    };
  }
}
