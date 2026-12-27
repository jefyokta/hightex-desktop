import { sequenceMatches } from "./comparison-text";

export interface ChapterBlockChange {
  main: { from: number; to: number };
  branch: { from: number; to: number };
}

export function pairedBlock(index: number, side: keyof ChapterBlockChange, changes: ChapterBlockChange[]) {
  let offset = 0;
  for (const change of changes) {
    const source = change[side];
    const target = change[side === "main" ? "branch" : "main"];
    if (index < source.from) break;
    if (index < source.to) return Math.min(target.from + index - source.from, Math.max(target.from, target.to - 1));
    offset = target.to - source.to;
  }
  return index + offset;
}

/** UI-only matching of normalized top-level blocks. The stored comparison is unchanged. */
export function chapterBlockChanges(before: unknown[], after: unknown[]) {
  const main = before.map(() => true);
  const branch = after.map(() => true);
  const left = before.map((node) => JSON.stringify(node));
  const right = after.map((node) => JSON.stringify(node));
  // Preserve navigation groups even when inline comparison can refine a long change.
  const matches = sequenceMatches(left, right, 100_000, false);
  for (const [i, j] of matches) main[i] = branch[j] = false;
  const changes: ChapterBlockChange[] = [];
  let mainFrom = 0,
    branchFrom = 0;
  for (const [mainTo, branchTo] of [...matches, [left.length, right.length]]) {
    if (mainFrom < mainTo || branchFrom < branchTo)
      changes.push({
        main: { from: mainFrom, to: mainTo },
        branch: { from: branchFrom, to: branchTo },
      });
    mainFrom = mainTo + 1;
    branchFrom = branchTo + 1;
  }
  return { main, branch, changes };
}

/** Preserve the existing highlight-only contract for callers that do not navigate. */
export function changedChapterBlocks(before: unknown[], after: unknown[]) {
  const { main, branch } = chapterBlockChanges(before, after);
  return { main, branch };
}
