import { CiteUtils } from "bibtex.js";
// @ts-expect-error citation-js does not ship TypeScript declarations.
import { plugins } from "citation-js";
import {
  citationAuthors,
  citationNameData,
  type CitationAuthor,
} from "./citation-authors";
import { referenceDetails } from "./reference-details";
import { isCitationValid } from "./citation";
import { t } from "./lang";
import { citationBibtex } from "./citation-serialization";

export interface ReferenceEditValues {
  title: string;
  type: string;
  authors: CitationAuthor[];
  editors: CitationAuthor[];
  year: string;
  publication: string;
  publisher: string;
  publisherPlace: string;
  volume: string;
  issue: string;
  pages: string;
  edition: string;
  isbn: string;
  issn: string;
  language: string;
  doi: string;
  url: string;
}

export type SaveReference = (
  citation: CiteUtils,
  values: ReferenceEditValues,
) => Promise<void>;

export function referenceEditValues(citation: CiteUtils): ReferenceEditValues {
  const {
    key: _,
    authors: __,
    editors: ___,
    doi: ____,
    rawDoi,
    sourceUrl,
    sourceLink: _____,
    ...details
  } = referenceDetails(citation);
  return {
    ...details,
    authors: citationAuthors(citation),
    editors: citationAuthors(citation, "editor"),
    doi: rawDoi,
    url: sourceUrl,
  };
}

interface BibEntry {
  type: string;
  label: string;
  properties: Record<string, string>;
}

// CSL fields and their equivalent BibTeX/BibLaTeX properties. Remove only aliases
// for fields the user changed; retain untouched dates, custom properties and names.
const fields = {
  title: ["title", ["title"]],
  authors: ["author", ["author"]],
  editors: ["editor", ["editor"]],
  year: ["issued", ["date", "year"]],
  publication: ["container-title", ["journaltitle", "journal", "booktitle"]],
  publisher: ["publisher", ["publisher", "institution", "school"]],
  publisherPlace: ["publisher-place", ["location", "address"]],
  volume: ["volume", ["volume"]],
  issue: ["issue", ["number", "issue"]],
  pages: ["page", ["pages"]],
  edition: ["edition", ["edition"]],
  isbn: ["ISBN", ["isbn"]],
  issn: ["ISSN", ["issn"]],
  language: ["language", ["langid", "language"]],
  doi: ["DOI", ["doi"]],
  url: ["URL", ["url", "howpublished"]],
} as const;

export function bibliographyWithDetails(
  bib: string,
  original: CiteUtils,
  values: ReferenceEditValues,
): string {
  const before = referenceEditValues(original);
  const changed = (Object.keys(fields) as (keyof typeof fields)[]).filter(
    (field) => JSON.stringify(values[field]) !== JSON.stringify(before[field]),
  );
  const typeChanged = values.type !== before.type;
  const entries: BibEntry[] = plugins.input.chainLink(bib);
  if (!Array.isArray(entries) || entries.length !== 1 || !entries[0].properties)
    throw Error(t("citation.viewer.edit_unreadable"));
  const entry = entries[0];
  const properties = { ...entry.properties };
  delete properties.abstract;
  delete properties.abstractnote;
  const serialize = (type = entry.type) =>
    `@${type}{${entry.label},\n${Object.entries(properties)
      .map(([field, value]) => `\t${field} = {${value}},`)
      .join("\n")}\n}\n`;
  if (!changed.length && !typeChanged) {
    return "abstract" in entry.properties || "abstractnote" in entry.properties
      ? serialize()
      : bib;
  }
  const data: Record<string, unknown> = { ...original.getCite() };
  delete data.abstract;
  delete data.abstractNote;
  // A changed type also needs its publication/publisher property to follow that type.
  if (typeChanged) {
    data.type = values.type;
    for (const field of ["publication", "publisher"] as const)
      if (!changed.includes(field)) changed.push(field);
  }
  for (const field of changed) {
    const [csl] = fields[field];
    const value = values[field];
    if (field === "authors" || field === "editors") {
      const names = citationNameData(values[field]);
      if (names.length) data[csl] = names;
      else delete data[csl];
    } else if (field === "year") {
      if (!/^\d{1,4}$/.test(values.year.trim()) || Number(values.year) < 1)
        throw Error(t("citation.viewer.invalid_year"));
      const issued = data.issued as { "date-parts"?: number[][] } | undefined;
      const parts = issued?.["date-parts"] ?? [[]];
      data.issued = {
        ...issued,
        "date-parts": parts.map((part) => [
          Number(values.year),
          ...part.slice(1),
        ]),
      };
      delete data.year;
    } else {
      const content = (value as string).trim();
      if (content) data[csl] = content;
      else delete data[csl];
    }
  }
  if (!isCitationValid(new CiteUtils(data)))
    throw Error(t("citation.viewer.required_fields"));
  const formatted: BibEntry = citationBibtex(data, "object");
  for (const field of changed) {
    if (field === "year" && entry.properties.date === undefined) {
      // Legacy month/day fields may carry precision not represented by the CSL parser.
      properties.year = values.year.trim();
      continue;
    }
    const [, aliases] = fields[field];
    for (const alias of aliases) {
      if (
        field === "url" &&
        alias === "howpublished" &&
        !/^https?:\/\//i.test(properties[alias] ?? "")
      )
        continue;
      delete properties[alias];
    }
    for (const alias of aliases)
      if (formatted.properties[alias] !== undefined)
        properties[alias] = formatted.properties[alias];
  }
  const result = serialize(typeChanged ? formatted.type : entry.type);
  if (!isCitationValid(new CiteUtils(result)))
    throw Error(t("citation.viewer.required_fields"));
  return result;
}
