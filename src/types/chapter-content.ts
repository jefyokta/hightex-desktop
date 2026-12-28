import type { RefKind } from "@/document-content/reference-label";

export interface ChapterRenderContext {
  graphs: ChapterGraphData[];
  equations: EquationGraph[];
  referenceLabels: Record<RefKind, Map<string, string>>;
  captionLabels: Map<string, string>;
  referenceTargets: Set<string>;
}

export type { SectionContentIssue as ChapterRenderIssue } from "../../shared/section-layout";
