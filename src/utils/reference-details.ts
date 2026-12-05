import { objectToBib, type CiteUtils } from "bibtex.js";

const text = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join("; ");
  return "";
};

const names = (value: unknown): string => {
  if (!Array.isArray(value)) return text(value);
  return value
    .map((name) => {
      if (!name || typeof name !== "object") return text(name);
      return (
        text(name.literal) ||
        [
          text(name.given),
          text(name["non-dropping-particle"]),
          text(name.family),
        ]
          .filter(Boolean)
          .join(" ")
      );
    })
    .filter(Boolean)
    .join(", ");
};

/** Match the existing external-link owner's HTTPS policy without changing stored URLs. */
export function referenceSourceUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {
    /* Missing or malformed metadata remains displayable. */
  }
  return undefined;
}

export function referenceDoi(
  value: string,
): { label: string; url: string } | undefined {
  let label = value.trim().replace(/^doi:\s*/i, "");
  if (/^https?:\/\//i.test(label)) {
    try {
      const url = new URL(label);
      if (
        !["doi.org", "dx.doi.org"].includes(url.hostname.toLowerCase()) ||
        url.username ||
        url.password
      )
        return;
      label = decodeURIComponent(url.pathname.slice(1));
    } catch {
      return;
    }
  }
  if (!/^10\.\d{4,9}\/\S+$/i.test(label) || /[\u0000-\u0020\u007f]/.test(label))
    return;
  return {
    label,
    url: `https://doi.org/${label.split("/").map(encodeURIComponent).join("/")}`,
  };
}

/** Read CSL metadata once for library cards and the shared read-only viewer. */
export function referenceDetails(citation: CiteUtils) {
  const data: Record<string, unknown> = citation.getCite();
  const issued = data.issued as
    | { "date-parts"?: (string | number)[][] }
    | undefined;
  const sourceUrl = text(data.URL) || text(data.url);
  const rawDoi = text(data.DOI) || text(data.doi);
  return {
    key: citation.getId(),
    title: citation.getTitle(),
    type: text(data.type),
    authors: names(data.author),
    editors: names(data.editor),
    year: text(data.year) || text(issued?.["date-parts"]?.[0]?.[0]),
    publication: text(data["container-title"]),
    publisher: text(data.publisher),
    publisherPlace: text(data["publisher-place"]),
    volume: text(data.volume),
    issue: text(data.issue),
    pages: text(data.page),
    edition: text(data.edition),
    isbn: text(data.ISBN),
    issn: text(data.ISSN),
    language: text(data.language),
    rawDoi,
    doi: referenceDoi(rawDoi),
    sourceUrl,
    sourceLink: referenceSourceUrl(sourceUrl),
  };
}

export function referenceBibtex(citation: CiteUtils): string {
  // citation-js generates a new label when formatting; keep the repository's key in copied BibTeX.
  return objectToBib(citation.getCite()).replace(
    /^(@[^\{]+\{)[^,]+,/,
    (_, prefix: string) => `${prefix}${citation.getId()},`,
  );
}
