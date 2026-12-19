import type { CategoryArchive } from "@/document-engine/category/archive";
import type { CategoryPresentation } from "@/document-engine/category/presentation";

export {};

declare global {
  type CategoryEditor = "front-matter" | "chapter" | "appendix" | "abbreviations" | "cv";
  type CategoryNavigation = { id: string; title: string; editor: CategoryEditor };
  type CategoryCondition = { field: string; equals: boolean };
  type CategoryTemplate = {
    template: string;
    cases?: readonly { when: CategoryCondition; template: string }[];
  };
  type CategoryFrontSection = CategoryTemplate & { id: string; content?: string; when?: CategoryCondition };
  type CategoryIndexSection = CategoryTemplate & {
    anchor: string;
    generator: "contents" | "tables" | "figures" | "abbreviations";
  };
  type AppendixPagePolicy = {
    sequence: "per-appendix" | "continue-body";
    numberOnOpeningPage: boolean;
  };
  type CategoryLegacyCitation = { mode?: "legacy-author-date"; style: string; locales: { inline: string; bibliography: string } };
  type CategoryCslCitationConfig = { mode: CslCitationMode; style: string; locale: string; fallbackLocale: string };
  type CategoryField = {
    type: "text" | "text-list" | "boolean" | "date" | "person";
    from: string[];
    format?: "name-period" | "present" | "date-id" | "year" | "month-day-en" | "ordinal-en";
    empty?: "missing" | "keep";
    default?: string | boolean | string[];
  };
  interface CategoryFormatConfig extends CategoryFormatMetadata {
    name: string;
    variant: CategoryVariant;
    minimumDocument: boolean;
    keywords?: { autoOrder?: boolean };
    settings: string;
    presentation?: string;
    navigation: CategoryNavigation[];
    print: {
      styles: string[];
      frontMatterOrder?: string[];
      front: CategoryFrontSection[];
      indexes: CategoryIndexSection[];
      chapters: string[];
      bibliography: CategoryTemplate & { anchor: string };
      appendix: CategoryTemplate & { content: string; anchor: string; pages?: AppendixPagePolicy };
      afterPagination: (CategoryTemplate & { generator: "cv" })[];
    };
    citation: CategoryLegacyCitation | CategoryCslCitationConfig;
  }
  type CategoryFormatDefinition = {
    keywords: { autoOrder: boolean };
    category: Category;
    navigation: CategoryNavigation[];
    print: CategoryFormatConfig["print"];
    citation: CategoryFormatConfig["citation"];
    cslCitation?: CslCitationProfile;
    presentation?: CategoryPresentation;
    fields: Readonly<Record<string, CategoryField>>;
    values?: Readonly<Record<string, string | boolean | string[]>>;
    archive: CategoryArchive;
  };

  interface CategoryDocumentFields {
    document: HighTexDocument;
    profile: DocumentProfile;
    print: { inFrame: boolean; watermarked?: boolean }
  }
}
