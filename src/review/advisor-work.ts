/** A ready revision can return a reviewed submission to the queue without changing its status. */
export function advisorSubmissionWork(
  directory: Pick<AdvisorDirectory, "queue" | "readyRevisionSubmissionIds">,
) {
  const ready = new Set(directory.readyRevisionSubmissionIds);
  const time = (value: string | null) => {
    const result = Date.parse(value ?? "");
    return Number.isFinite(result) ? result : Infinity;
  };
  return directory.queue
    .filter((item) => ready.has(item.id) || item.status !== "reviewed")
    .slice()
    .sort(
      (a, b) =>
        Number(ready.has(b.id)) - Number(ready.has(a.id)) ||
        time(a.createdAt) - time(b.createdAt) ||
        a.id.localeCompare(b.id, "en", { numeric: true }),
    );
}
