import type { Node as ModelNode } from "@tiptap/pm/model";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import type { PaginationGeometry } from "@/pagination-engine/options";
import type {
  SectionCompositionDefinition,
  SectionLayoutIdentity,
  SectionLayoutResult,
} from "../../../shared/section-layout";
import type { ChapterRenderContext } from "@/types/chapter-content";
import type { ChapterSurface, ChapterSurfaceInput, MountChapterSurface } from "./chapter-surface";
import type { PrefixPass, TablePrefix } from "@/pagination-engine/measurement/table-prefix";
import { measureEditor } from "@/pagination-engine/measurement/measure-chapter";
import { FlowCache } from "@/pagination-engine/flow/text-flow";
import { applyPageGeometry } from "@/pagination-engine/options";
import { waitForPrintImages } from "@/compiler/print-resources";
import { waitForContentFonts } from "@/document-engine/resources/fonts";
import { sha256Text } from "@/utils/sha256";
import { abortable } from "@/utils/abortable";
import { SectionComposition } from "../composition/section-composition";
import { SectionLayoutSession } from "./layout-session";
import { LayoutConvergence, LayoutConvergenceError } from "./layout-convergence";
import { sectionSourceLocator } from "./source-locator";
import { sectionSourceMap } from "../projection/source-map";
import { sectionLayoutEffects } from "./layout-effects";
import { sectionLayoutDecisions } from "./layout-decisions";
import { SectionViewport } from "../projection/section-viewport";
import type { PageLayout } from "@/pagination-engine/flow/page-planner";
import type { SectionLayoutCache } from "./layout-cache";
import { PaginationLayoutError } from "@/exception/pagination-layout-error";
import { CategoryFormat } from "../category";

interface ChapterLayoutInput {
  incremental?: boolean;
  sectionId: string;
  source: ModelNode;
  model: DocumentRenderModel;
  geometry: PaginationGeometry;
  className: string;
  categoryDigest?: string;
  counter?: number;
  composition?: SectionCompositionDefinition;
  images: { data(key: string): Promise<string | undefined> };
  resourcesHash: string;
  presentationHash: string;
  context: ChapterRenderContext;
  sourceTargets: ReadonlyMap<string, string>;
}
export interface CompiledChapter {
  readonly result: Readonly<SectionLayoutResult>;
  readonly source: ModelNode;
  readonly headingNumbers: ReadonlyMap<string, string>;
  readonly captionLabels: ReadonlyMap<string, string>;
  readonly paper: HTMLElement;
  readonly root: HTMLElement;
  readonly plan: PageLayout;
  destroy(): void;
}

const hash = (value: unknown) => sha256Text(JSON.stringify(value));

interface LayoutSurface {
  key: string;
  paper: HTMLElement;
  chapter: ChapterSurface;
  composition?: SectionComposition;
}

/** One canonical measuring owner for editable sections. Adapters supply resolved data only. */
export class ChapterLayoutCompiler {
  readonly session = new SectionLayoutSession((error) =>
    console.error("Chapter layout observer failed", error),
  );
  private readonly compiled = new Set<CompiledChapter>();
  private readonly flow = new FlowCache();
  private prefix?: TablePrefix;
  private flowContext = "";
  private retained?: LayoutSurface;
  private surfaceEpoch = 0;
  private disposed = false;

  constructor(
    private readonly mount: MountChapterSurface,
    private readonly cache?: SectionLayoutCache,
  ) {}

  private async identity(
    input: ChapterLayoutInput,
    signal: AbortSignal,
  ): Promise<SectionLayoutIdentity> {
    const { source, geometry, model } = input;
    const [sourceHash, optionsHash] = await abortable(
      Promise.all([
        hash(source.toJSON()),
        hash([geometry, input.className, input.counter, input.composition, input.categoryDigest]),
      ]),
      signal,
    );
    return {
      documentId: model.document.id,
      sectionId: input.sectionId,
      sourceHash,
      optionsHash,
      resourcesHash: input.resourcesHash,
      presentationHash: input.presentationHash,
    };
  }

  /** Footer queries need no DOM or mutable plan when this exact revision is cached. */
  async pageCount(input: ChapterLayoutInput, signal: AbortSignal) {
    const identity = await this.identity(input, signal);
    signal.throwIfAborted();
    const count = this.cache?.pageCount(identity);
    if (count !== undefined) return count;
    const compiled = await this.compileSection(input, identity, signal);
    try {
      return compiled.result.pages;
    } finally {
      compiled.destroy();
    }
  }

  async compile(input: ChapterLayoutInput, signal: AbortSignal) {
    const identity = await this.identity(input, signal);
    return this.compileSection(input, identity, signal, this.cache?.get(identity));
  }

  private async compileSection(
    input: ChapterLayoutInput,
    identity: SectionLayoutIdentity,
    signal: AbortSignal,
    cached?: ReturnType<SectionLayoutCache["get"]>,
  ): Promise<CompiledChapter> {
    const { source, geometry, model } = input;
    const { optionsHash } = identity;
    const job = this.session.begin(identity, signal);
    if (cached) {
      const template = document.createElement("template");
      template.innerHTML = cached.result.html;
      const paper = template.content.firstElementChild as HTMLElement;
      Object.assign(paper.style, {
        position: "absolute",
        left: "-100000px",
        top: "0px",
      });
      document.body.append(paper);
      try {
        await waitForPrintImages(paper, job.signal);
        await waitForContentFonts(paper, job.signal);
        const result = this.session.publish(job, cached.result);
        return this.own(input, result, paper, cached.plan);
      } catch (error) {
        paper.remove();
        if (!job.signal.aborted) this.session.invalidate("cancel", error);
        throw error;
      }
    }
    const key = JSON.stringify([
      input.sectionId,
      optionsHash,
      input.resourcesHash,
      input.presentationHash,
      input.context.graphs
        .flatMap((graph) => graph.headings)
        .filter((heading) => heading.chapterId === input.sectionId)
        .map((heading) => [heading.id, heading.numbering]),
    ]);
    if (
      this.retained &&
      (this.retained.key !== key ||
        this.retained.chapter.source.type.schema !== source.type.schema)
    )
      this.clearSurface();
    const retained = this.retained;
    this.retained = undefined;
    const surfaceEpoch = this.surfaceEpoch;
    const paper = retained?.paper ?? document.createElement("div");
    if (!retained) {
      paper.className = `page ${input.className}`;
      paper.dataset.paginationSurface = "";
      if (input.categoryDigest) paper.setAttribute(CategoryFormat.paperAttribute, input.categoryDigest);
      paper.style.cssText =
        "position:absolute;left:-100000px;top:0;margin:0;transform:none;zoom:1";
      paper.style.setProperty("--start-counter", String(input.counter ?? 0));
      applyPageGeometry(paper, geometry);
      document.body.append(paper);
    }
    let chapter = retained?.chapter;
    let composition = retained?.composition;
    try {
      const urls = new Map<string, string | undefined>();
      const keys = new Set<string>();
      source.descendants((node) => {
        if (node.type.name === "image") keys.add(node.attrs.src);
      });
      await abortable(
        Promise.all(
          Array.from(keys, async (key) => {
            urls.set(key, await input.images.data(key));
          }),
        ),
        job.signal,
      );
      const content: ChapterSurfaceInput = {
        source,
        model,
        context: input.context,
        images: { url: (key) => urls.get(key) },
        identity: job.identity,
      };
      if (chapter) {
        composition?.apply({ breaks: [], generated: [] });
        chapter.update(content);
      } else {
        chapter = this.mount(paper, content);
        composition =
          input.composition &&
          new SectionComposition(document, input.composition);
        if (composition) {
          composition.body.append(chapter.view.dom.parentElement!);
          paper.prepend(composition.element);
        }
      }
      await chapter.waitForImages(job.signal);
      await waitForPrintImages(paper, job.signal);
      await waitForContentFonts(paper, job.signal);
      await abortable(document.fonts.ready, job.signal);
      if (key !== this.flowContext) {
        this.flow.clear();
        this.prefix = undefined;
        this.flowContext = key;
      }
      const plan = await this.paginate(chapter, input, job.signal, composition);
      const mapped = sectionSourceMap(
        chapter.view,
        job.identity,
        geometry,
        input.sourceTargets,
        plan.anchors,
      );
      const frame = new SectionViewport(paper, geometry, plan.pages);
      let html: string;
      try {
        html = frame.context.outerHTML;
      } finally {
        frame.dispose();
      }
      const result = this.session.publish(job, {
        identity: job.identity,
        sourceSize: source.content.size,
        pages: plan.pages,
        geometry,
        html,
        ...mapped,
        decisions: sectionLayoutDecisions(
          source,
          job.identity,
          plan.decisions ?? [],
        ),
        effects: sectionLayoutEffects(plan),
        composition: input.composition,
        issues: [
          ...chapter.issues,
          ...(plan.issues ?? []).map((issue) => ({
            kind: issue.kind,
            key: issue.key,
            message: issue.message,
            source: sectionSourceLocator(
              source,
              job.identity,
              issue.from,
              issue.to,
            ),
          })),
        ],
      });
      this.cache?.set(result, plan);
      const surface: LayoutSurface = { key, paper, chapter, composition };
      return this.own(input, result, paper, plan, () => {
        if (
          this.disposed ||
          surfaceEpoch !== this.surfaceEpoch ||
          surface.key !== this.flowContext
        ) {
          surface.chapter.destroy();
          surface.paper.remove();
        } else {
          this.clearSurface();
          this.retained = surface;
        }
      });
    } catch (error) {
      chapter?.destroy();
      paper.remove();
      if (!job.signal.aborted) this.session.invalidate("cancel", error);
      if (error instanceof PaginationLayoutError && !error.source)
        throw new PaginationLayoutError(
          error.cause,
          error.range,
          sectionSourceLocator(
            source,
            job.identity,
            error.range.from,
            error.range.to,
          ),
        );
      throw error;
    }
  }

  /** Settle one canonical surface; adapters never carry a second convergence loop. */
  private async paginate(
    chapter: ChapterSurface,
    input: ChapterLayoutInput,
    signal: AbortSignal,
    composition?: SectionComposition,
  ) {
    let convergence = new LayoutConvergence(input.sectionId);
    for (;;) {
      signal.throwIfAborted();
      // Each recovery pass must independently measure the same source.
      const cache = convergence.retryOf ? new FlowCache() : this.flow;
      // Both passes read the last converged revision, never each other.
      const pass: PrefixPass | undefined = input.incremental && !convergence.retryOf
        ? { previous: this.prefix } : undefined;
      const plan = await measureEditor(
        chapter.view,
        cache,
        signal,
        input.geometry,
        composition,
        pass,
      );
      signal.throwIfAborted();
      if (!plan)
        throw Error(
          `Chapter ${input.sectionId} measuring surface is disconnected or has zero width`,
        );
      chapter.applyLayout(input.source, plan);
      composition?.apply({ breaks: plan.breaks, generated: plan.generated });
      try {
        if (convergence.record(plan) === "stable") {
          this.prefix = pass?.candidate;
          return chapter.layout;
        }
      } catch (error) {
        if (convergence.retryOf || !LayoutConvergenceError.isOscillation(error)) throw error;
        signal.throwIfAborted();
        this.flow.clear();
        this.prefix = undefined;
        convergence = new LayoutConvergence(input.sectionId, error);
      }
    }
  }

  private own(
    input: ChapterLayoutInput,
    result: Readonly<SectionLayoutResult>,
    paper: HTMLElement,
    plan: PageLayout,
    release = () => paper.remove(),
  ) {
    const compiled: CompiledChapter = {
      result,
      source: input.source,
      paper,
      plan,
      root:
        paper.querySelector<HTMLElement>("[data-section-composition]") ??
        paper.querySelector<HTMLElement>(".tiptap")!,
      headingNumbers: new Map(
        input.context.graphs
          .flatMap((graph) => graph.headings)
          .slice()
          .reverse()
          .map((item) => [item.id, item.numbering]),
      ),
      captionLabels: input.context.captionLabels,
      destroy: () => {
        if (this.compiled.delete(compiled)) release();
      },
    };
    this.compiled.add(compiled);
    return compiled;
  }

  /** Keep at most one reusable surface, owned by this compiler rather than its result cache. */
  clearSurface() {
    this.surfaceEpoch++;
    this.retained?.chapter.destroy();
    this.retained?.paper.remove();
    this.retained = undefined;
  }

  dispose() {
    this.disposed = true;
    this.session.dispose();
    this.clearSurface();
    this.flow.clear();
    this.prefix = undefined;
    this.flowContext = "";
    for (const compiled of this.compiled) compiled.destroy();
  }
}
