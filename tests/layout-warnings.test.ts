import { expect, test } from "bun:test";
import { updateLayoutWarnings } from "../src/editor/pagination/diagnostic";
import type { PaginationDiagnostic } from "../src/types/pagination/diagnostic";

const citation: PaginationDiagnostic = {
  level: "warning",
  contentKind: "citation",
  code: "content.unresolved",
  message: "Missing source",
  source: { chapterId: "document.1", nodeId: "cite-a", from: 3, to: 4, sourceRevision: "old" },
};

test("typing preserves existing warnings and refreshes navigation without another notice", () => {
  const initial = updateLayoutWarnings(new Map(), [citation], false);
  expect(initial.added?.issue).toBe(citation);
  const pending = updateLayoutWarnings(initial.current, [], true);
  expect(pending.current).toBe(initial.current);
  const moved = {
    ...citation,
    source: { ...citation.source!, from: 12, to: 13, sourceRevision: "new" },
  };
  const ready = updateLayoutWarnings(pending.current, [moved], false);
  expect(ready.added).toBeUndefined();
  expect(ready.current.get(initial.added!.key)?.source).toEqual(moved.source);
});

test("announce new and recurring problems but leave fatal errors to the report handler", () => {
  const first = updateLayoutWarnings(new Map(), [citation], false);
  const another = { ...citation, source: { ...citation.source!, nodeId: "cite-b" } };
  const next = updateLayoutWarnings(first.current, [citation, another], false);
  expect(next.added?.issue).toBe(another);
  expect(updateLayoutWarnings(next.current, [another, citation], false).added).toBeUndefined();
  const reduced = updateLayoutWarnings(next.current, [another], false);
  expect(reduced.added).toBeUndefined();
  const resolved = updateLayoutWarnings(reduced.current, [{ ...citation, level: "fatal" }], false);
  expect(resolved.current.size).toBe(0);
  expect(resolved.added).toBeUndefined();
  expect(updateLayoutWarnings(resolved.current, [citation], false).added?.issue).toBe(citation);
});
