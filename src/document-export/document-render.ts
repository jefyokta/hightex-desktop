import type { DocumentRenderModel } from "@/types/document-snapshot";
import type { PaginationGeometry } from "@/editor/pagination/options";
import type {
  SectionGroup,
  SectionOptions,
} from "@/types/pagination/section-options";
import type { DocumentResourceContext } from "@/document-engine/resources/contracts";
import type { DocumentEngineOptions, DocumentSection, DocumentPage, TemplateSection } from "@/types/document-engine";
import { DocumentSections } from "@/document-engine/adapters/current-category";
import { createEditorDocumentEngine } from "@/document-engine/adapters/editor-document";
import type { DocumentEngine } from "@/document-engine";
import {
  mergeSectionGroups,
  mergeSectionOptions,
  sectionGroup,
} from "@/utils/section-options";
import { documentLayoutCache } from "../editor/document/layout-cache";
import { resolveDocumentProfile } from "@/utils/document-profile";
import type { CategoryFormat, CategoryTemplates } from "@/document-engine/category";
import { categoryLegacyCitationRenderer } from "@/utils/citation";
import { hxcStaticSection } from "@/document-engine/adapters/hxc-front-matter";
import { layoutCheckpoint } from "@/document-engine/layout/checkpoint";
import {
  bodyNumberingChapters,
  bodyChapterLabels,
  type CountedChapter,
} from "@/document-engine/numbering";
import { EditorSectionRenderer } from "@/document-engine/renderers/editor";
import { DocumentEngineError } from "@/exception/document-engine-error";
import { TemplateSectionRenderer } from "@/document-engine/renderers/template";

/** Frozen inputs shared by document composition and page-number metadata. No live view ownership. */
export interface DocumentExportInput {
  data: HighTexDocument;
  model: DocumentRenderModel;
  category: Category;
  format?: CategoryFormat;
  version?: string;
  baseGeometry: PaginationGeometry;
  sectionOptions?: DocumentEngineOptions["sections"];
  active?: { id: string; group: SectionGroup; options?: SectionOptions };
  resources: DocumentResourceContext;
  appearance: string;
  sourceHash: string;
}

/** One document render lifecycle shared by export and editor page-number metadata. */
export class DocumentRenderSession {
  readonly output = document.createElement("main");
  private parts?: DocumentSections;
  private presentation?: CategoryTemplates;
  private engine?: DocumentEngine;
  private releaseStyle?: () => void;
  private disposed = false;
  private started = false;

  constructor(
    readonly input: DocumentExportInput,
    private readonly options: { editableFields?: boolean } = {},
  ) {
    this.output.className = "editor-pdf-pages";
    this.output.style.cssText = "position:absolute;left:-100000px;top:0";
    document.body.append(this.output);
  }

  async render(
    signal: AbortSignal,
    options: DocumentEngineOptions & { watermark?: boolean } = {},
    hooks?: (engine: DocumentEngine) => void,
  ) {
    const parts = await this.prepare(signal, options.watermark === true);
    return this.renderPrepared(parts, signal, options, hooks);
  }

  /** Derive only the live footer. Export always assembles the complete document. */
  async chapterLabels(signal: AbortSignal, chapter: string) {
    const checkpoint = layoutCheckpoint(signal);
    const parts = await this.prepare(signal);
    const chapters = bodyNumberingChapters(parts.sections, chapter);
    if (!chapters) {
      const engine = await this.renderPrepared(parts, signal, {});
      const id = this.sectionId(chapter);
      return engine.sections.find((section) => section.id === id)?.labels;
    }

    const { input } = this;
    const runId = crypto.randomUUID();
    const policies = this.sectionPolicies({});
    const counts: CountedChapter[] = [];
    const renderer = this.editorRenderer(parts.model);
    try {
      for (const section of chapters) {
        await checkpoint();
        try {
          const definition = {
            ...section,
            options: this.resolvedOptions(section, policies),
          };
          const pageCount = await renderer.pageCount(definition, signal);
          counts.push({ definition, pageCount });
        } catch (cause) {
          signal.throwIfAborted();
          throw new DocumentEngineError(
            {
              runId,
              documentId: input.data.id,
              stage: "section",
              sectionId: section.id,
              sectionTitle: section.title,
              sectionKind: section.kind,
            },
            cause,
          );
        }
      }
      return bodyChapterLabels(counts);
    } finally {
      renderer.destroy();
    }
  }

  private resolvedOptions(
    section: DocumentSection,
    policies: NonNullable<DocumentEngineOptions["sections"]>,
  ) {
    const group = sectionGroup(section);
    const override = policies[group];
    const format = this.input.format;
    if (!format?.presentation && !override) return section.options;
    const merged = mergeSectionOptions(section.options, override);
    return format?.presentation ? format.sectionOptions(group, section.id, merged) : merged;
  }

  private async renderPrepared(
    parts: DocumentSections,
    signal: AbortSignal,
    options: DocumentEngineOptions,
    hooks?: (engine: DocumentEngine) => void,
  ) {
    const { input } = this;
    const presentation = input.format?.presentation;
    const policies = this.sectionPolicies(options);
    const sections = presentation
      ? parts.sections.map((section) => ({
          ...section, options: this.resolvedOptions(section, policies),
        }))
      : parts.sections;
    this.engine = createEditorDocumentEngine(
      input.baseGeometry,
      parts.model,
      input.resources,
      { sections: presentation ? undefined : policies },
      documentLayoutCache(),
      presentation?.digest,
    );
    hooks?.(this.engine);
    await this.engine.render(
      this.output,
      sections,
      input.data.id,
      signal,
    );
    return this.engine;
  }

  private async prepare(signal: AbortSignal, watermarked = false) {
    if (this.disposed || this.started)
      throw Error("Document rendering is single-use");
    this.started = true;
    const input = this.input;
    const format = input.format;
    signal.throwIfAborted();
    if (this.disposed) throw Error("Document rendering is disposed");
    const fields = {
      document: input.data,
      profile: resolveDocumentProfile(input.data),
      print: { inFrame: false, watermarked },
    };
    const model = format?.usesCslCitations
      ? { ...input.model, cslCitations: format.documentCitations(input.model, fields) }
      : input.model;
    if (format) {
      this.presentation = format.templates(fields, document, categoryLegacyCitationRenderer, this.options);
      await this.presentation.embedAssets("images");
      signal.throwIfAborted();
    }
    this.releaseStyle = format?.mountStyle(document);
    return this.parts = new DocumentSections({
      document: input.data,
      category: input.category,
      model,
      appendixPages: format?.print.appendix.pages,
      presentation: this.presentation,
      version: input.version,
    });
  }

  private sectionPolicies(options: DocumentEngineOptions) {
    const input = this.input;
    const policies = mergeSectionGroups(input.sectionOptions);
    if (input.active?.options) {
      const group = input.active.group;
      policies[group] = mergeSectionOptions(
        policies[group],
        input.active.options,
      );
    }
    return mergeSectionGroups(policies, options.sections);
  }

  sectionId(chapter: string) {
    return this.parts?.sections.find((section) =>
      section.kind === "editor" && section.chapter === chapter
    )?.id;
  }

  editorChapter(sectionId: string) {
    const section = this.parts?.sections.find(({ id }) => id === sectionId);
    if (section?.kind === "editor") return section.chapter;
  }

  /** Preview the active section with provisional numbering before full composition.
   * Both passes borrow one frozen source, template binding and resource lifetime. */
  async preview(
    signal: AbortSignal,
    watermark: boolean,
    selected: string | undefined,
    publish: (section: DocumentSection, pages: readonly DocumentPage[]) => Promise<void>,
  ) {
    const parts = await this.prepare(signal, watermark);
    const current = selected ? parts.sections.find(({ id }) => id === selected) : parts.sections[0];
    if (current && current.id !== "bibliography" && !(current.kind === "template" && current.index)) {
      await this.previewSection(current, parts.model, signal, pages => publish(current, pages));
    }
    signal.throwIfAborted();
    const engine = await this.renderPrepared(parts, signal, {});
    return { engine, titles: new Map(parts.sections.map(({ id, title }) => [id, title])) };
  }

  async previewChapter(chapter: string, signal: AbortSignal, publish: (pages: readonly DocumentPage[]) => Promise<void>) {
    const parts = await this.prepare(signal);
    const current = parts.sections.find(section => section.kind === "editor" && section.chapter === chapter);
    if (!current || current.kind !== "editor") throw Error("Missing editable section " + chapter);
    await this.previewSection(current, parts.model, signal, publish);
  }

  private async previewSection(
    current: DocumentSection, model: DocumentRenderModel, signal: AbortSignal,
    publish: (pages: readonly DocumentPage[]) => Promise<void>,
  ) {
    const definition = { ...current, options: this.resolvedOptions(current, this.sectionPolicies({})) };
    const renderer = definition.kind === "editor" ? this.editorRenderer(model) : undefined;
    try {
      const rendered = definition.kind === "editor"
        ? await renderer!.render(definition, { runId: this.input.data.id, signal })
        : await this.renderTemplate(definition, signal);
      try {
        await publish(rendered.pages);
      } finally {
        rendered.destroy();
      }
    } finally {
      renderer?.destroy();
    }
  }

  private editorRenderer(model: DocumentRenderModel) {
    const { baseGeometry, resources, format } = this.input;
    return new EditorSectionRenderer(
      baseGeometry, model, resources, documentLayoutCache(), format?.presentation?.digest,
    );
  }

  private renderTemplate(section: TemplateSection, signal: AbortSignal) {
    return new TemplateSectionRenderer(this.input.baseGeometry, this.input.resources)
      .render(section, { runId: this.input.data.id, signal });
  }

  /** Unnumbered sheets can render without laying out the rest of the document. */
  async renderIndependentSheet(id: string, signal: AbortSignal) {
    const { sections } = await this.prepare(signal);
    const current = sections.find((section) => section.id === id);
    const presentation = this.presentation;
    if (!presentation || (current && (current.kind !== "template" || current.numbering !== "none"))) return;
    const conditional = !current && presentation.format.print.front
      .find((section) => section.id === id && section.when && !section.content);
    const section = current || (conditional && hxcStaticSection(id, presentation.render(conditional).root));
    if (!section) return;
    const group = sectionGroup(section);
    const policy = mergeSectionOptions(section.options, this.sectionPolicies({})[group]);
    section.options = presentation.format.sectionOptions(group, id, policy);
    const rendered = await this.renderTemplate(section, signal);
    return { rendered, hidden: !current };
  }

  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.engine?.destroy();
    this.parts?.destroy();
    this.presentation?.dispose();
    this.releaseStyle?.();
    this.output.remove();
  }
}
