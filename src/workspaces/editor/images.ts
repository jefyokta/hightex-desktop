/** The view that borrows this URL releases it on replacement or unmount. */
export function createImageResource(blob: Blob) {
  const url = URL.createObjectURL(blob);
  return { blob, url, release: () => URL.revokeObjectURL(url) };
}
