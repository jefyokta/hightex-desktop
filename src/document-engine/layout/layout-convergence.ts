import type { PageLayout } from "@/editor/pagination/flow/page-planner";
import { PaginationLayoutError } from "@/exception/pagination-layout-error";

const metrics = [
  "from", "to", "fromPage", "toPage", "page", "height", "marginTop",
  "scale", "top", "bottom", "left", "width", "x", "y", "displacement", "offset",
] as const;
type Measurements = Partial<Record<(typeof metrics)[number], number>>;

export class LayoutConvergenceError extends Error {
  constructor(
    detail: string,
    readonly pattern: "oscillation" | "unstable",
    initialFailure?: Error,
  ) {
    const message = pattern === "oscillation" ? `${detail}. Layout oscillation (A → B → A → B)` : detail;
    super(initialFailure ? `Fresh measurement retry failed. ${message}` : message, {
      cause: initialFailure,
    });
    this.name = "LayoutConvergenceError";
  }

  static isOscillation(error: unknown): error is LayoutConvergenceError | PaginationLayoutError {
    const cause = error instanceof PaginationLayoutError ? error.cause : error;
    return cause instanceof LayoutConvergenceError && cause.pattern === "oscillation";
  }
}

/** One chapter compilation. Only a failed final pass needs a detailed comparison. */
export class LayoutConvergence {
  private static readonly maxPasses = 4;
  private previous = "";
  private twoPassesAgo?: string;
  private previousRepeated = false;
  private pass = 0;

  constructor(
    private readonly sectionId: string,
    readonly retryOf?: Error,
  ) {}

  record(plan: PageLayout): "pending" | "stable" {
    const signature = JSON.stringify(plan);
    this.pass++;
    if (signature === this.previous) return "stable";

    // A → B → A can still settle. Both alternating pairs must repeat.
    const repeated = signature === this.twoPassesAgo;
    if (this.pass >= LayoutConvergence.maxPasses) {
      const pattern = this.previousRepeated && repeated ? "oscillation" : "unstable";
      throw this.failure(JSON.parse(this.previous), plan, pattern);
    }

    this.previousRepeated = repeated;
    this.twoPassesAgo = this.previous;
    this.previous = signature;
    return "pending";
  }

  private failure(
    before: PageLayout,
    after: PageLayout,
    pattern: LayoutConvergenceError["pattern"],
  ): Error {
    const message = `Chapter ${this.sectionId} pagination did not settle after ${this.pass} passes`;
    const summary = `${message}. Pass ${this.pass - 1} → ${this.pass}, pages ${before.pages} → ${after.pages}`;

    // Report one observable change. Never include template HTML or authored text.
    const groups = [
      "breaks", "rows", "scales", "generated", "decisions", "anchors", "furniture", "issues",
    ] as const;
    for (const group of groups) {
      const prior = before[group] ?? [];
      const current = after[group] ?? [];
      const count = Math.max(prior.length, current.length);
      for (let index = 0; index < count; index++) {
        const left = prior[index];
        const right = current[index];
        if (JSON.stringify(left) === JSON.stringify(right)) continue;

        const item = right ?? left;
        const change = this.describe(left, right);
        const detail = `${summary}. ${group}[${index}] ${change}`;
        if ("slot" in item && item.slot)
          return new LayoutConvergenceError(`${detail}, template slot ${item.slot}`, pattern, this.retryOf);
        const error = new LayoutConvergenceError(detail, pattern, this.retryOf);
        if ("from" in item)
          return new PaginationLayoutError(error, {
            from: item.from,
            to: item.to ?? item.from,
          });
        return error;
      }
    }
    return new LayoutConvergenceError(summary, pattern, this.retryOf);
  }

  private describe(before?: Measurements, after?: Measurements): string {
    if (!before) return "added";
    if (!after) return "removed";
    for (const key of metrics) {
      const left = before[key];
      const right = after[key];
      if (typeof left === "number" && typeof right === "number" && left !== right)
        return `${key} ${left} → ${right}`;
    }
    return "changed";
  }
}
