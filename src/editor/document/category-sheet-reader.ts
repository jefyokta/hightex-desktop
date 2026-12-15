import { pageTargets } from "@/document-engine/page-content";
import { DocumentRenderSession } from "@/document-export/document-render";
import { prepareDocumentExport } from "@/document-export/source/prepare-document";
import type { CategoryFormat } from "@/document-engine/category";
import { observeDocumentSources } from "../storage/document-source-observer";
import { CategoryEditorNavigation } from "./category-navigation";
import type { Document } from ".";

/** Keep only the DOM for HXC sheets while browsing one document revision. */
export class CategorySheetReader {
  private readonly lifetime = new AbortController();
  private readonly ready: Promise<void>;
  private readonly theme: MutationObserver;
  private revision = new AbortController();
  private shared?: Promise<ReadonlyMap<string, CategorySheetView>>;
  private readonly independent = new Map<string, Promise<CategorySheetView | undefined>>();
  private readonly changed: () => void;

  constructor(
    private readonly owner: Document,
    private readonly format: CategoryFormat,
    changed: () => void,
  ) {
    this.changed = changed;
    this.ready = observeDocumentSources(
      [owner.id], () => this.invalidate(), this.lifetime.signal, { ignoreFileMetadata: true },
    ).ready;
    void this.ready.catch(() => {});
    this.theme = new MutationObserver(() => this.invalidate());
    this.theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  }

  refresh() {
    this.invalidate();
  }

  private invalidate() {
    this.clear();
    this.revision = new AbortController();
    this.changed();
  }

  async read(id: string): Promise<CategorySheetView | undefined> {
    const { signal } = this.revision;
    await this.ready;
    signal.throwIfAborted();
    if (!this.shared && (id === "cover" || id === "cv"))
      return this.readIndependent(id, signal);
    this.shared ??= this.readDocument(signal).catch((error) => {
      if (!signal.aborted) this.shared = undefined;
      throw error;
    });
    const sheets = await this.shared;
    signal.throwIfAborted();
    return sheets.get(id) ?? this.readIndependent(id, signal);
  }

  private async start(signal: AbortSignal) {
    const input = await prepareDocumentExport(this.owner, signal, {
      includeBundled: true,
      includeDraft: !this.owner.getVersion(),
    });
    signal.throwIfAborted();
    if (input.format?.identity.digest !== this.format.identity.digest)
      throw new DOMException("Category revision changed", "AbortError");
    return new DocumentRenderSession(input, { editableFields: true });
  }

  private async readDocument(signal: AbortSignal) {
    const rendering = await this.start(signal);
    try {
      const engine = await rendering.render(signal);
      signal.throwIfAborted();
      const routes = new Map(CategoryEditorNavigation.chapters(this.owner).flatMap((chapter) => {
        const id = CategoryEditorNavigation.sheetId(chapter);
        return id ? [[id, chapter.getChapter()] as const] : [];
      }));
      const destinations = new Map<string, string>();
      const pages = new Map<string, HTMLElement[]>();
      for (const page of engine.documentPages) {
        const id = page.element.dataset.documentSection!;
        if (routes.has(id)) {
          const section = pages.get(id) ?? [];
          section.push(page.element.cloneNode(true) as HTMLElement);
          pages.set(id, section);
        }
        const route = rendering.editorChapter(id) ?? routes.get(id);
        if (route)
          for (const target of pageTargets(page))
            if (!destinations.has(target.id)) destinations.set(target.id, route);
      }
      return new Map(Array.from(pages, ([id, pages]) => [id, { pages, destinations }]));
    } finally {
      rendering.destroy();
    }
  }

  private readIndependent(id: string, signal: AbortSignal) {
    const cached = this.independent.get(id);
    if (cached) return cached;
    const request = this.renderIndependent(id, signal).catch((error) => {
      if (!signal.aborted) this.independent.delete(id);
      throw error;
    });
    this.independent.set(id, request);
    return request;
  }

  private async renderIndependent(id: string, signal: AbortSignal): Promise<CategorySheetView | undefined> {
    const rendering = await this.start(signal);
    try {
      const sheet = await rendering.renderIndependentSheet(id, signal);
      if (!sheet) return;
      try {
        signal.throwIfAborted();
        return {
          pages: sheet.rendered.pages.map(({ element }) => element.cloneNode(true) as HTMLElement),
          destinations: new Map(),
          hidden: sheet.hidden,
        };
      } finally {
        sheet.rendered.destroy();
      }
    } finally {
      rendering.destroy();
    }
  }

  private clear() {
    this.revision.abort();
    this.shared = undefined;
    this.independent.clear();
  }

  dispose() {
    this.theme.disconnect();
    this.lifetime.abort();
    this.clear();
  }
}
