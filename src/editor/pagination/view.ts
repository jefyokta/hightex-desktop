import type { Editor } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import type { Node as ModelNode } from "@tiptap/pm/model";
import type { Chapter } from "../chapter";
import { getEditorChapter } from "../event";
import { paginationGeometry, type PaginationOptions } from "./options";
import {
  paginationKey,
  type PaginationState,
  type PaginationUpdate,
} from "./state";
import { PaginationSurface } from "./surface";
import { PaginationCaret } from "./caret";
import { paginationSection } from "./section-context";
import { SectionComposition } from "@/document-engine/composition/section-composition";
import {
  ChapterLayoutCompiler,
  type CompiledChapter,
} from "@/document-engine/layout/chapter-compiler";
import { EditorLayoutSource } from "../chapter/layout-source";
import { documentLayoutCache } from "../document/layout-cache";
import { paginationReport } from "./report-error";
import { paginationDiagnostic } from "./diagnostic";
import { mergeSectionOptions } from "@/utils/section-options";

/** Schedule canonical chapter compilation; the live DOM only consumes published effects. */
export class PaginationView {
  readonly sources = new EditorLayoutSource();
  private readonly compiler = new ChapterLayoutCompiler(documentLayoutCache());
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: number;
  private scrollPort?: HTMLElement;
  private lastScroll = -Infinity;
  private destroyed = false;
  private readonly surface: PaginationSurface;
  private readonly caret: PaginationCaret;
  private task?: AbortController;
  private pendingQueued = false;

  constructor(
    private view: EditorView,
    private readonly editor: Editor,
  ) {
    this.surface = new PaginationSurface(view.dom);
    this.caret = new PaginationCaret(view);
    editor.on("beforeTransaction", this.caret.beforeEdit);
    this.sources.events.on("changed", ({ reason }) => {
      if (reason === "resources") this.caret.resourceChanged();
      this.compiler.session.invalidate(reason);
      this.schedule();
    });
    document.fonts.addEventListener("loading", this.fontsLoading);
    document.fonts.addEventListener("loadingdone", this.fontsChanged);
    view.dom.addEventListener("compositionend", this.schedule);
    view.dom.addEventListener("compositionstart", this.compositionStarted);
    view.dom.addEventListener(
      "section-composition-change",
      this.compositionChanged,
    );
    this.update(view);
  }

  update(view: EditorView, previous?: EditorState) {
    this.view = view;
    const state = paginationKey.getState(view.state)!;
    const contextChanged = this.sources.update(
      state.enabled ? getEditorChapter(this.editor) : undefined,
      view.state.doc,
    );
    const before = previous && paginationKey.getState(previous);
    this.present(state);
    if (!state.enabled) {
      this.deactivate(before?.enabled === true);
      return;
    }
    if (!this.scrollPort) {
      this.scrollPort = view.dom.closest<HTMLElement>("#main-scroll") ?? undefined;
      this.scrollPort?.addEventListener("scroll", this.onScroll, { passive: true });
    }

    const sourceChanged = previous?.doc !== view.state.doc;
    const optionsChanged =
      before !== undefined && before.options !== state.options;
    if (contextChanged || optionsChanged || !state.displayedSection)
      this.caret.clear();
    else if (sourceChanged) this.caret.track();
    else if (!previous?.selection.eq(view.state.selection)) this.caret.clear();

    if (sourceChanged) this.compiler.session.invalidate("source");
    else if (optionsChanged) this.compiler.session.invalidate("options");

    if (!before?.enabled) this.scheduleLayout(0);
    else if (contextChanged || sourceChanged || optionsChanged) this.schedule();
    else if (state.layout.error && !before.pending && state.pending)
      this.scheduleLayout(0);
  }

  private present(state: PaginationState) {
    this.surface.update(state, this.geometry(state.options, getEditorChapter(this.editor)));
    SectionComposition.forEditor(this.view.dom)?.apply(
      {
        breaks: state.layout.breaks,
        generated: state.enabled ? state.layout.generated : [],
      },
      state.layoutComposition ?? null,
    );
  }

  private geometry(options: PaginationOptions, chapter?: Chapter) {
    const group = paginationSection(this.view.dom.closest(".page"));
    const format = chapter?.document.getCustomCategoryFormat();
    if (!format?.presentation || !chapter) return paginationGeometry(options, group);
    const key = chapter.getChapter();
    const id = group === "appendix"
      ? "attachment"
      : format.print.front.find((section) => section.content === key)?.id ?? key;
    const section = format.sectionOptions(
      group, id, mergeSectionOptions(options.sections?.[group], options.section),
    );
    return paginationGeometry({ ...options, sections: undefined, section }, group);
  }

  private deactivate(wasEnabled: boolean) {
    this.caret.clear();
    this.task?.abort();
    if (wasEnabled) this.compiler.session.invalidate("cancel");
    this.cancelScheduled();
    this.compiler.clearSurface();
  }

  /** Only derived plugin state is published; source and undo history are untouched. */
  private dispatch(update: PaginationUpdate) {
    this.view.dispatch(
      this.view.state.tr
        .setMeta(paginationKey, update)
        .setMeta("addToHistory", false),
    );
  }

  private schedule = () => this.scheduleLayout(120);

  private onScroll = () => {
    this.lastScroll = performance.now();
  };

  // Only queued work yields. Never discard a result because the user scrolled.
  readonly scrollDelay = () => Math.ceil(this.lastScroll + 180 - performance.now());

  private scheduleLayout(delay: number) {
    if (this.destroyed || !paginationKey.getState(this.view.state)?.enabled)
      return;
    this.markPending();
    this.task?.abort();
    this.cancelScheduled();
    const deadline = performance.now() + 2000;
    const enqueueFrame = () => {
      const remaining = Math.min(this.scrollDelay(), deadline - performance.now());
      if (delay && remaining > 0 && paginationKey.getState(this.view.state)?.displayedSection) {
        this.timer = setTimeout(enqueueFrame, Math.ceil(remaining));
        return;
      }
      this.timer = undefined;
      this.frame = requestAnimationFrame(() => {
        this.frame = undefined;
        void this.compileLayout();
      });
    };
    if (delay === 0) enqueueFrame();
    else this.timer = setTimeout(enqueueFrame, delay);
  }

  private cancelScheduled() {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }

  private markPending() {
    if (this.pendingQueued) return;
    this.pendingQueued = true;
    queueMicrotask(() => {
      this.pendingQueued = false;
      if (this.destroyed) return;
      const state = paginationKey.getState(this.view.state);
      if (!state?.enabled || state.pending) return;
      this.dispatch({ pending: true });
    });
  }

  private fontsChanged = () => {
    this.caret.fontsReady();
    this.sources.presentationChanged();
  };
  private compositionChanged = () => {
    this.compiler.session.invalidate("options");
    this.schedule();
  };
  private fontsLoading = () => {
    this.caret.resourceChanged();
    this.suspend("presentation");
  };
  private compositionStarted = () => {
    this.caret.clear();
    this.suspend("source");
  };

  private suspend(reason: "source" | "presentation") {
    this.markPending();
    this.task?.abort();
    this.compiler.session.invalidate(reason);
    this.cancelScheduled();
  }

  private async compileLayout() {
    const state = paginationKey.getState(this.view.state);
    if (
      this.destroyed ||
      !state?.enabled ||
      this.view.composing ||
      document.fonts.status === "loading"
    )
      return;
    const chapter = getEditorChapter(this.editor);
    if (!chapter) return;
    this.sources.update(chapter, this.view.state.doc);
    const task = new AbortController();
    this.task?.abort();
    this.task = task;
    const source = this.view.state.doc;
    const options = state.options;
    let compiled: CompiledChapter | undefined;
    try {
      compiled = await this.compileChapter(
        chapter,
        source,
        options,
        task.signal,
      );
      if (!compiled || !this.canPublish(task, source, options)) return;
      const restoreCaret = this.caret.capture();
      this.dispatch({ compiled });
      restoreCaret?.();
      // Publication releases the lease. Only the compiler may retain its bounded
      // measuring surface; the result cache and the live editor never own it.
    } catch (error) {
      if (task.signal.aborted || this.destroyed) return;
      this.caret.clear();
      this.reportFailure(error, chapter);
    } finally {
      compiled?.destroy();
      if (this.task === task) this.task = undefined;
    }
  }

  private async compileChapter(
    chapter: Chapter,
    source: ModelNode,
    options: PaginationOptions,
    signal: AbortSignal,
  ): Promise<CompiledChapter | undefined> {
    const host = this.view.dom.closest<HTMLElement>(
      "[data-section-composition-pending],[data-section-composition-error]",
    );
    if (host?.dataset.sectionCompositionPending === "true") return;
    if (host?.dataset.sectionCompositionError)
      throw Error(host.dataset.sectionCompositionError);

    const input = await this.sources.read(source, signal);
    return this.compiler.compile(
      {
        ...input,
        source,
        sectionId: chapter.getId(),
        geometry: this.geometry(options, chapter),
        categoryDigest: chapter.document.getCustomCategoryFormat()?.presentation?.digest,
        className: chapter.getHtmlClass(),
        counter: chapter.getNumber(),
        composition: SectionComposition.forEditor(this.view.dom)?.definition,
      },
      signal,
    );
  }

  private canPublish(
    task: AbortController,
    source: ModelNode,
    options: PaginationOptions,
  ): boolean {
    return (
      !task.signal.aborted &&
      !this.destroyed &&
      this.view.state.doc === source &&
      paginationKey.getState(this.view.state)?.options === options
    );
  }

  private reportFailure(error: unknown, chapter: Chapter) {
    console.error("Editor pagination failed", error);
    this.dispatch({
      failedSection: chapter.getId(),
      error: error instanceof Error ? error.message : String(error),
      diagnostic: paginationDiagnostic(error),
    });
    const report = paginationReport(
      error,
      `Pagination editor ${chapter.getId()}`,
    );
    if (report) {
      report.setId(`pagination-layout:${chapter.getId()}`);
      throw report;
    }
  }

  destroy() {
    this.destroyed = true;
    this.scrollPort?.removeEventListener("scroll", this.onScroll);
    this.editor.off("beforeTransaction", this.caret.beforeEdit);
    this.caret.clear();
    this.task?.abort();
    this.cancelScheduled();
    this.compiler.dispose();
    this.sources.dispose();
    document.fonts.removeEventListener("loading", this.fontsLoading);
    document.fonts.removeEventListener("loadingdone", this.fontsChanged);
    this.view.dom.removeEventListener("compositionend", this.schedule);
    this.view.dom.removeEventListener(
      "compositionstart",
      this.compositionStarted,
    );
    this.view.dom.removeEventListener(
      "section-composition-change",
      this.compositionChanged,
    );
    this.surface.destroy();
  }
}
