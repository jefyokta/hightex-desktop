import { Cite, plugins } from "./citation-engine";

export interface BibEntry {
  type: string;
  label: string;
  properties: Record<string, string>;
}

/** Read fields before CSL conversion, which drops unrecognized BibTeX properties. */
export function bibEntries(bib: string): BibEntry[] {
  const entries = plugins.input.chainLink(bib);
  return Array.isArray(entries) && entries.every((entry) =>
    entry && typeof entry.type === "string" && typeof entry.label === "string" &&
    entry.properties && typeof entry.properties === "object"
  ) ? entries : [];
}

export function serializeBibEntry({ type, label, properties }: BibEntry) {
  return `@${type}{${label},\n${Object.entries(properties)
    .map(([field, value]) => `\t${field} = {${value}},`)
    .join("\n")}\n}\n`;
}

/** Keep Unicode publication text: citation-js's ASCII mode drops unsupported scripts. */
export function citationBibtex(
  data: Record<string, unknown>,
  format: "text",
): string;
export function citationBibtex(
  data: Record<string, unknown>,
  format: "object",
): BibEntry;
export function citationBibtex(
  data: Record<string, unknown>,
  format: "text" | "object",
): string | BibEntry {
  const escape = (value: unknown) =>
    typeof value === "string"
      ? value.replace(/[\\{}%&#_$]/g, (character) =>
          character === "\\" ? "\\textbackslash{}" : `\\${character}`,
        )
      : value;
  const input = Object.fromEntries(
    Object.entries(data).filter(
      ([, value]) =>
        value !== "" &&
        value !== undefined &&
        (!Array.isArray(value) || value.length > 0),
    ),
  );
  for (const field of [
    "title",
    "original-title",
    "container-title",
    "publisher",
    "publisher-place",
    "edition",
    "language",
  ])
    if (input[field])
      input[field] = Array.isArray(input[field])
        ? (input[field] as unknown[]).map(escape)
        : escape(input[field]);
  for (const field of ["author", "editor"]) {
    if (Array.isArray(input[field]))
      input[field] = (input[field] as unknown[]).map((name) =>
        name && typeof name === "object"
          ? Object.fromEntries(
              Object.entries(name).map(([key, value]) => [key, escape(value)]),
            )
          : escape(name),
      );
  }
  const config = plugins.config.get("@bibtex");
  const previous = { ...config.format };
  try {
    config.format.asciiOnly = false;
    config.format.useIdAsLabel = true;
    const result = new Cite(input).format("biblatex", { format });
    return format === "object" ? result[0] : result;
  } finally {
    Object.assign(config.format, previous);
  }
}
