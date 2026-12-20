import { CiteUtils } from "bibtex.js";
import type { ExternalReferenceRequest } from "../../shared/external-reference";
import { citationNameData } from "./citation-authors";
import {
  bibliographyWithDetails,
  type ReferenceEditValues,
} from "./reference-edit";
import { isCitationValid, parseBibtexInput } from "./citation";
import { t } from "./lang";
import { citationBibtex } from "./citation-serialization";
import type { ReferenceRepository } from "@/editor/storage/reference-repository";

/** Missing publication dates/names remain empty for review; never invent citation metadata. */
export function externalReferenceCitation(
  request: ExternalReferenceRequest,
): CiteUtils {
  const reference = request.reference;
  const id = `external_${request.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if ("format" in reference) {
    const parsed = parseBibtexInput(reference.bibtex);
    if (parsed.errors.length || parsed.entries.length !== 1)
      throw Error(t("citation.external.single_bibtex"));
    return parsed.entries[0].cite.setId(id);
  }
  return new CiteUtils({
    id,
    title: reference.title,
    type: reference.type,
    URL: reference.url,
    author: citationNameData(reference.authors),
    editor: citationNameData(reference.editors),
    ...(reference.year
      ? { issued: { "date-parts": [[Number(reference.year)]] } }
      : {}),
    "container-title": reference.publication,
    publisher: reference.publisher,
    DOI: reference.doi,
    volume: reference.volume,
    issue: reference.issue,
    page: reference.pages,
    ISBN: reference.isbn,
    ISSN: reference.issn,
    language: reference.language,
  });
}

export function externalReferenceBibliography(
  original: CiteUtils,
  values: ReferenceEditValues,
  sourceBib?: string,
): string {
  if (!/^\d{1,4}$/.test(values.year.trim()) || Number(values.year) < 1)
    throw Error(t("citation.viewer.invalid_year"));
  const bib = bibliographyWithDetails(
    sourceBib ?? citationBibtex(original.getCite(), "text"),
    original,
    values,
  );
  if (!isCitationValid(new CiteUtils(bib)))
    throw Error(t("citation.viewer.required_fields"));
  return bib;
}

/** Save a connector delivery using the same repository rules as the Desktop library. */
export async function saveExternalReference(
  request: ExternalReferenceRequest,
  repository: Pick<ReferenceRepository, "importBibtex">,
): Promise<{ key: string } | { error: string; retryable: boolean }> {
  let bibtex: string;
  try {
    const citation = externalReferenceCitation(request);
    if (!isCitationValid(citation))
      return { error: t("citation.viewer.required_fields"), retryable: false };
    bibtex = "format" in request.reference
      ? request.reference.bibtex
      : citationBibtex(citation.getCite(), "text");
  } catch (cause) {
    return {
      error: cause instanceof Error ? cause.message : String(cause),
      retryable: false,
    };
  }
  try {
    const result = await repository.importBibtex(bibtex);
    return result.errors.length || result.records.length !== 1
      ? {
          error: result.errors.join(" ") || t("citation.external.failed"),
          retryable: false,
        }
      : { key: result.records[0].key };
  } catch (cause) {
    return {
      error: cause instanceof Error ? cause.message : String(cause),
      retryable: true,
    };
  }
}
