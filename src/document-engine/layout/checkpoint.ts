/** Yield only when a time slice is spent, and honor cancellation between slices. */
export function layoutCheckpoint(signal: AbortSignal) {
  let deadline = performance.now() + 6;
  return async () => {
    signal.throwIfAborted();
    if (performance.now() < deadline) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
    deadline = performance.now() + 6;
  };
}
