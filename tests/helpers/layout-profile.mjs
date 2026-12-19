import { ChapterLayoutCompiler } from "/src/document-engine/layout/chapter-compiler.ts";
import { LayoutConvergence } from "/src/document-engine/layout/layout-convergence.ts";
import { EditorLayoutSource } from "/src/editor/chapter/layout-source.ts";
import { ReadOnlyChapter } from "/src/editor/chapter/read-only-chapter.ts";
import { FlowLayout } from "/src/editor/pagination/flow/apply-flow.ts";
import { FlowCache } from "/src/editor/pagination/flow/flow-cache.ts";
import { GeneratedFlow } from "/src/editor/pagination/flow/generated-flow.ts";
import { PagePlanner } from "/src/editor/pagination/flow/page-planner.ts";
import { LayoutSnapshot } from "/src/editor/pagination/measurement/layout-snapshot.ts";
import { TableRows } from "/src/editor/pagination/tables/table-rows.ts";
import { PaginationView } from "/src/editor/pagination/view.ts";

// Renderer-only observations. Keep the original promise and return value intact.
export class LayoutProfile {
  #restore = [];
  constructor(tables = false) {
    this.reset();
    try {
      this.#time(PaginationView, "compileLayout", "layout");
      this.#time(EditorLayoutSource, "read", "source");
      this.#time(ChapterLayoutCompiler, "compile", "compile");
      this.#time(ChapterLayoutCompiler, "paginate", "paginate");
      this.#time(ReadOnlyChapter, "resolve", "presentation");
      this.#time(ReadOnlyChapter, "applyLayout", "apply");
      this.#time(LayoutSnapshot, "copy", "snapshot.copy");
      this.#time(LayoutSnapshot, "margin", "snapshot.margin");
      this.#time(LayoutSnapshot, "spacer", "snapshot.spacer");
      this.#time(LayoutSnapshot, "destroy", "snapshot.destroy");
      this.#time(GeneratedFlow, "collect", "generated");
      this.#time(PagePlanner, "plan", "plan");
      this.#time(LayoutConvergence, "record", "convergence");
      if (tables) {
        this.#time(FlowLayout, "apply", "flow.apply");
        this.#time(TableRows, "freeze", "rows.freeze");
        this.#time(TableRows, "refresh", "rows.refresh");
        this.#time(TableRows, "grow", "rows.grow");
      }

      const profile = this;
      const get = FlowCache.prototype.get;
      this.#restore.push(() => { FlowCache.prototype.get = get; });
      FlowCache.prototype.get = function (...args) {
        const lines = get.apply(this, args);
        profile.flow[lines ? "hit" : "miss"]++;
        return lines;
      };
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  reset() {
    this.phases = [];
    this.flow = { hit: 0, miss: 0 };
  }

  #time(owner, name, phase) {
    const original = owner.prototype[name];
    if (typeof original !== "function") throw Error(`Missing ${owner.name}.${name}`);
    this.#restore.push(() => { owner.prototype[name] = original; });
    const profile = this;
    owner.prototype[name] = function (...args) {
      return profile.time(phase, original, this, args);
    };
  }

  time(phase, original, receiver, args) {
    const start = performance.now();
    const done = () => this.phases.push({ phase, start, ms: performance.now() - start });
    try {
      const result = original.apply(receiver, args);
      if (result instanceof Promise) result.then(done, done);
      else done();
      return result;
    } catch (error) {
      done();
      throw error;
    }
  }

  dispose() {
    for (const restore of this.#restore.splice(0)) restore();
  }
}
