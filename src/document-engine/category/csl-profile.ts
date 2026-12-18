import type { CategoryArchive } from "./archive";
import { CategoryCitationProcessor } from "./citation-processor";
import { CategoryPackageError } from "@/exception/category-package-error";

export class CategoryCslProfileReader {
  constructor(private readonly pkg: CategoryArchive) {}

  read(citation: CategoryCslCitationConfig): CslCitationProfile {
    const locale = this.pkg.text(citation.locale);
    const fallbackLocale = this.pkg.text(citation.fallbackLocale);
    const language = /<locale\b[^>]*\bxml:lang=["']([a-zA-Z-]+)["']/.exec(locale)?.[1];
    if (!language)
      throw new CategoryPackageError(citation.locale, "CSL locale requires xml:lang");
    if (!/<locale\b/.test(fallbackLocale))
      throw new CategoryPackageError(citation.fallbackLocale, "expected a CSL locale");

    const style = this.pkg.text(citation.style);
    const profile = { mode: citation.mode, style, locale, fallbackLocale, language };
    const keys = ["alpha", "beta", "gamma"];
    const references = new Map(keys.map((key) => [key, `@book{${key},author={Example, A},title={${key}},year={2024}}`]));

    try {
      if (citation.mode === "author-date-csl") this.validateAuthorDateStyle(style);

      const groups = [{ keys: ["beta"] }, { keys }, { keys: ["alpha"], narrative: true }];
      const rendered = new CategoryCitationProcessor(profile).resolve(groups, references);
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

  private validateAuthorDateStyle(style: string) {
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
}
