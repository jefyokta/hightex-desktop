export const EXTERNAL_REFERENCE_LINK_LIMIT = 7500;
export const EXTERNAL_REFERENCE_TYPES = [
  "webpage",
  "article-journal",
  "book",
  "chapter",
  "paper-conference",
  "thesis",
  "report",
  "dataset",
] as const;

export type ExternalReferenceName =
  | string
  | { firstName: string; lastName: string };

export interface ExternalReference {
  title: string;
  url: string;
  type: (typeof EXTERNAL_REFERENCE_TYPES)[number];
  authors: ExternalReferenceName[];
  editors: ExternalReferenceName[];
  year: string;
  publication: string;
  publisher: string;
  doi: string;
  volume: string;
  issue: string;
  pages: string;
  isbn: string;
  issn: string;
  language: string;
}

export interface ExternalReferenceRequest {
  id: string;
  workspaceId: string;
  reference: ExternalReferenceInput;
  save?: boolean;
}

export type ExternalReferenceInput =
  | ExternalReference
  | { format: "bibtex"; bibtex: string };

export function validateExternalReferenceInput(
  value: unknown,
  bibtexLimit = 6000,
): ExternalReferenceInput {
  if (value && typeof value === "object" && "format" in value) {
    if (
      value.format !== "bibtex" ||
      !("bibtex" in value) ||
      typeof value.bibtex !== "string" ||
      !value.bibtex.trim() ||
      value.bibtex.length > bibtexLimit
    )
      throw Error(
        `bibtex: expected nonempty BibTeX up to ${bibtexLimit} characters`,
      );
    return { format: "bibtex", bibtex: value.bibtex.trim() };
  }
  return validateExternalReference(value);
}

export interface ExternalReferencesAPI {
  pending(): Promise<ExternalReferenceRequest | null>;
  dismiss(id: string): Promise<void>;
  complete(
    id: string,
    result: { key: string } | { error: string; retryable: boolean },
  ): Promise<void>;
  onChange(callback: () => void): () => void;
}

/** The browser and desktop share one bounded, versioned external-input contract. */
export function validateExternalReference(value: unknown): ExternalReference {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("reference: expected an object");
  const input = value as Record<string, unknown>;
  const text = (field: string, required = false): string => {
    const value = input[field];
    if (value === undefined && !required) return "";
    if (
      typeof value !== "string" ||
      value.length > 3000 ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
    )
      throw Error(`${field}: expected text up to 3000 characters`);
    if (required && !value.trim()) throw Error(`${field}: required`);
    return value.trim();
  };
  const names = (field: string): ExternalReferenceName[] => {
    const value = input[field];
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 40)
      throw Error(`${field}: expected up to 40 names`);
    return value.map((name, index) => {
      const label = `${field}[${index}]`;
      if (typeof name === "string" && name.trim() && name.length <= 300)
        return name.trim();
      if (
        name &&
        typeof name === "object" &&
        typeof name.firstName === "string" &&
        typeof name.lastName === "string" &&
        name.firstName.length <= 300 &&
        name.lastName.length <= 300 &&
        (name.firstName.trim() || name.lastName.trim())
      )
        return {
          firstName: name.firstName.trim(),
          lastName: name.lastName.trim(),
        };
      throw Error(`${label}: expected a nonempty name`);
    });
  };
  const title = text("title", true);
  const url = text("url", true);
  let source: URL;
  try {
    source = new URL(url);
  } catch {
    throw Error("url: expected an HTTP or HTTPS URL");
  }
  if (
    !["http:", "https:"].includes(source.protocol) ||
    source.username ||
    source.password
  )
    throw Error("url: expected an HTTP or HTTPS URL without credentials");
  const type = input.type ?? "webpage";
  if (!EXTERNAL_REFERENCE_TYPES.includes(type as ExternalReference["type"]))
    throw Error("type: unsupported reference type");
  const year = text("year");
  if (year && (!/^\d{1,4}$/.test(year) || Number(year) < 1))
    throw Error("year: expected a year between 1 and 9999");
  return {
    title,
    url,
    type: type as ExternalReference["type"],
    year,
    authors: names("authors"),
    editors: names("editors"),
    publication: text("publication"),
    publisher: text("publisher"),
    doi: text("doi"),
    volume: text("volume"),
    issue: text("issue"),
    pages: text("pages"),
    isbn: text("isbn"),
    issn: text("issn"),
    language: text("language"),
  };
}

export function externalReferenceLink(
  reference: ExternalReferenceInput,
): string {
  const url = new URL("hightex://reference/add");
  url.searchParams.set("v", "1");
  url.searchParams.set(
    "data",
    JSON.stringify(validateExternalReferenceInput(reference)),
  );
  if (url.href.length > EXTERNAL_REFERENCE_LINK_LIMIT)
    throw Error(
      "reference: metadata exceeds the external-link limit (7500 characters)",
    );
  return url.href;
}

export function parseExternalReferenceLink(
  value: string | URL,
): ExternalReferenceInput {
  const raw = String(value);
  if (raw.length > EXTERNAL_REFERENCE_LINK_LIMIT)
    throw Error("reference: external link exceeds 7500 characters");
  const url = new URL(raw);
  if (
    url.protocol !== "hightex:" ||
    url.host !== "reference" ||
    url.pathname !== "/add" ||
    url.username ||
    url.password ||
    url.hash
  )
    throw Error("reference: expected hightex://reference/add");
  if (
    url.searchParams.getAll("v").length !== 1 ||
    url.searchParams.get("v") !== "1"
  )
    throw Error("v: unsupported reference protocol version");
  if (url.searchParams.getAll("data").length !== 1)
    throw Error("data: expected one reference payload");
  let data: unknown;
  try {
    data = JSON.parse(url.searchParams.get("data")!);
  } catch {
    throw Error("data: expected valid JSON");
  }
  return validateExternalReferenceInput(data);
}
