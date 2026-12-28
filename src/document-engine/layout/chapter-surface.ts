import type { Node as ModelNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";
import type { PageLayout } from "@/pagination-engine/flow/page-planner";
import type { ChapterRenderContext, ChapterRenderIssue } from "@/types/chapter-content";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import type { SectionLayoutIdentity } from "../../../shared/section-layout";

/** The same resolved revision is used for a new mount and a retained surface. */
export interface ChapterSurfaceInput {
  readonly source: ModelNode;
  readonly model: DocumentRenderModel;
  readonly context: ChapterRenderContext;
  readonly images: { url(key: string): string | undefined };
  readonly identity: Pick<SectionLayoutIdentity, "sectionId" | "sourceHash">;
}

export interface ChapterSurface {
  readonly source: ModelNode;
  readonly view: EditorView;
  readonly issues: readonly ChapterRenderIssue[];
  readonly layout: PageLayout;
  update(input: ChapterSurfaceInput): void;
  waitForImages(signal: AbortSignal): Promise<void>;
  applyLayout(source: ModelNode, layout: PageLayout): void;
  destroy(): void;
}

export type MountChapterSurface = (
  paper: HTMLElement,
  input: ChapterSurfaceInput,
) => ChapterSurface;
