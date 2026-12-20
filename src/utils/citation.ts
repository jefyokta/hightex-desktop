import { bibToObject, CiteUtils } from "bibtex.js";
import { Cite, plugins } from "./citation-engine";
import { bibEntries, citationBibtex, serializeBibEntry } from "./citation-serialization";
export type CitationFormat = { template: string; inline?: string; bibliography?: string };

export function documentCitationFormat(style: string, inline: string, bibliography: string) {
  const registry = plugins.config.get("@csl");
  const template = registry.templates.get("apa") === style ? "apa" : `hxc-${crypto.randomUUID()}`;
  if (template !== "apa") registry.templates.add(template, style);
  const restore: (() => void)[] = [];
  const locale = (xml: string) => {
    const element = new DOMParser().parseFromString(xml, "application/xml").documentElement;
    const key = element.getAttribute("xml:lang");
    if (element.localName !== "locale" || !key) throw Error("Invalid HXC citation locale");
    const previous = registry.locales.get(key);
    if (previous !== xml) {
      registry.locales.add(key, xml);
      restore.push(() => {
        if (registry.locales.get(key) !== xml) return;
        if (previous) registry.locales.add(key, previous);
        else registry.locales.delete(key);
      });
    }
    return key;
  };
  const dispose = () => {
    while (restore.length) restore.pop()?.();
    if (template !== "apa") registry.templates.delete(template);
  };
  try {
    const inText = locale(inline);
    const entries = locale(bibliography);
    return { template, inline: inText, bibliography: entries === "en-US" ? undefined : entries, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export function formatBibliography(entries: readonly string[], format?: CitationFormat): string {
  if (!entries.length) return "";
  return new Cite(entries.join("\n")).format("bibliography", {
    format: "html",
    template: format?.template ?? "apa",
    ...(format?.bibliography ? { lang: format.bibliography } : {}),
  });
}

export const categoryLegacyCitationRenderer: CategoryLegacyCitationRenderer = {
  open: documentCitationFormat,
  bibliography: formatBibliography,
};

export function formatCitationBibliography(citation: CiteUtils, format?: CitationFormat): string {
  return new Cite(citation.getCite()).format("bibliography", {
    format: "text",
    template: format?.template ?? "apa",
    lang: format?.inline ?? "id-ID",
  });
}
export const formatManual = (text: string, year: string, citeA?: boolean) => {
  return citeA ? `${text} (${year})` : `(${text}, ${year})`;
};

const normalizeBibKey = (key: string) => {
  const normalized = key
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9._:-]/g, "")
    .replace(/^[_\.:-]+|[_\.:-]+$/g, "");

  return normalized || `cite_${Date.now()}`;
};

const normalizeBibtexKeys = (content: string) => {
  return content.replace(
    /@([A-Za-z]+)\s*{\s*([^,]+?)\s*,/g,
    (_, type, rawKey) => {
      const key = normalizeBibKey(rawKey);
      return `@${type}{${key},`;
    },
  );
};

const ignoredFields = new Set([
  "abstract", "abstractnote", "file", "attachments", "itemtype", "itemid",
  "librarycatalog", "dateadded", "datemodified", "uri", "extra", "notes",
  "tags", "collections", "rights",
]);

const sanitizeCslItem = (item: any) => {
  return Object.keys(item).reduce((acc: any, key) => {
    if (ignoredFields.has(key.toLowerCase())) return acc;
    acc[key] = item[key];
    return acc;
  }, {} as any);
};

const getCitationYear = (cite: CiteUtils) => {
  const data = cite.getCite() as any;
  if (typeof data.year === "string" && data.year.trim()) {
    return data.year.trim();
  }

  const issued = data.issued as any;
  const dateParts = issued?.["date-parts"] || issued?.["date-parts"]?.[0];
  if (Array.isArray(dateParts) && dateParts.length > 0) {
    const year = dateParts[0];
    return typeof year === "number" ? String(year) : year;
  }

  return undefined;
};

const hasAuthorOrEditor = (cite: CiteUtils) => {
  const data = cite.getCite() as any;
  const author = data.author;
  const editor = data.editor;

  const hasAuthor = Array.isArray(author)
    ? author.length > 0
    : typeof author === "string" && author.trim().length > 0;
  const hasEditor = Array.isArray(editor)
    ? editor.length > 0
    : typeof editor === "string" && editor.trim().length > 0;

  return hasAuthor || hasEditor;
};

export const isCitationValid = (cite: CiteUtils) => {
  const title = cite.getTitle()?.trim();
  const year = getCitationYear(cite);

  return Boolean(title && year && hasAuthorOrEditor(cite));
};

export type ParsedCitation = {
  key: string;
  bib: string;
  cite: CiteUtils;
  originalKey: string;
};

export const parseBibtexInput = (content: string) => {
  const value = content.trim();
  if (!value) {
    return {
      entries: [] as ParsedCitation[],
      errors: ["No BibTeX content provided."],
    };
  }

  try {
    const input = normalizeBibtexKeys(value);
    const parsed = bibToObject(input) as any[];
    const sources = bibEntries(input);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return {
        entries: [] as ParsedCitation[],
        errors: ["No valid BibTeX entries were found."],
      };
    }

    const entries = parsed.map((item, index) => {
      const originalKey = String(item.id || item["citation-key"]);
      const key = normalizeBibKey(originalKey);
      const sanitized = sanitizeCslItem(item);
      const normalized = {
        ...sanitized,
        id: key,
        "citation-key": key,
      };
      // Keep fields that are lost in a CSL round trip, without retaining private
      // Zotero metadata. Only pair entries when the parser kept their identity.
      const source = sources[index];
      const bib = source?.label === originalKey && sources.length === parsed.length
        ? serializeBibEntry({
            ...source,
            label: key,
            properties: Object.fromEntries(Object.entries(source.properties)
              .filter(([field]) => !ignoredFields.has(field.toLowerCase()))),
          })
        : citationBibtex(normalized, "text");
      const cite = new CiteUtils(normalized).setId(key);

      return {
        key,
        bib,
        cite,
        originalKey,
      };
    });

    return {
      entries,
      errors: [] as string[],
    };
  } catch (error) {
    return {
      entries: [] as ParsedCitation[],
      errors: [
        "Unable to parse the provided BibTeX input. Please use valid BibTeX formatting.",
      ],
    };
  }
};

export const formatInTextCitation = (cites: CiteRecord[], citeA = false, format?: CitationFormat) => {
  if (!cites.length) {
    return {
      biblios: ["(unknown citation)"],
      inText: "(unknown citation)",
    };
  }

  const inTexts: string[] = [];
  const biblios: string[] = [];

  for (const cite of cites) {
    const utils = new CiteUtils(cite.bib).setId(cite.key);
    inTexts.push(citeA ? utils.toCiteA() : utils.toCite().slice(1, -1));

    biblios.push(formatCitationBibliography(utils, format));
  }

  return {
    inText: formatCitationText(inTexts, citeA),
    biblios,
  };
};

const formatCitationText = (citations: string[], citeA: boolean): string => {
  if (!citations.length) {
    return "(unknown citation)";
  }

  if (!citeA) {
    return `(${citations.join("; ")})`;
  }

  if (citations.length === 1) {
    return citations[0];
  }

  if (citations.length === 2) {
    return citations.join(" dan ");
  }

  const last = citations[citations.length - 1];

  return `${citations.slice(0, -1).join(", ")}, dan ${last}`;
};
