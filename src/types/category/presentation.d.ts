import type { PageMargins, SectionGroup, SectionOptions } from "@/types/pagination/section-options";

export {};

declare global {
  type CategoryPresentationSection = Omit<SectionOptions, "margins"> & { marginsMm?: Partial<PageMargins> };
  interface CategoryPresentationDefinition {
    paper: "A4";
    defaults?: CategoryPresentationSection;
    groups?: Partial<Record<SectionGroup, CategoryPresentationSection>>;
    sections?: Record<string, CategoryPresentationSection>;
    documentStyles?: string[];
    templateStyles?: string[];
    fonts?: { name: string; file: string; weight: number; style: "normal" | "italic" }[];
    body?: { font?: string; sizePt?: number; lineHeight?: number };
  }
}
