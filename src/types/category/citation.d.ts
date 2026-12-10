import type { documentCitationFormat, formatBibliography } from "@/utils/citation";

export {};

declare global {
  interface CategoryLegacyCitationRenderer {
    open: typeof documentCitationFormat;
    bibliography: typeof formatBibliography;
  }

  type CslCitationMode = "numeric-csl" | "author-date-csl";
  type CslCitationProfile = {
    mode: CslCitationMode;
    style: string;
    locale: string;
    fallbackLocale: string;
    language: string;
  };
  type CategoryCitationGroup = { keys: readonly string[]; narrative?: boolean };
  type CitationToken = { text: string; reference?: string; anchor?: string };
  type ResolvedCitation = { tokens: CitationToken[]; missing: string[] };
  type CslBibliography = { html: string; anchors: string[] };
  type CslCitationPresentation = {
    mode: CslCitationMode;
    citations: ReadonlyMap<string, ResolvedCitation>;
    bibliography?: CslBibliography;
  };
}
