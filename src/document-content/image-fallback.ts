/** A portable, deterministic content placeholder shared by editor and layout. */
export const MISSING_IMAGE_SOURCE =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240"><rect x="1" y="1" width="398" height="238" fill="#fff" stroke="#b91c1c"/><text x="200" y="124" text-anchor="middle" font-family="serif" font-size="20" fill="#b91c1c">Gambar tidak tersedia</text></svg>',
  );

export function missingImage(image: HTMLImageElement) {
  image.src = MISSING_IMAGE_SOURCE;
  image.alt = "Gambar tidak tersedia";
}

/** Empty figures have no asset yet. Keep the picker itself out of the printed image. */
export function emptyImageSource(width: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="200">
    <rect width="100%" height="100%" rx="6" fill="#f5f6f8" stroke="#959da9" stroke-dasharray="6 4"/>
    <g transform="translate(${width / 2 - 16} 72)" stroke="#64748b" stroke-width="2" fill="none" stroke-linejoin="round">
      <rect x="2" y="3" width="28" height="26" rx="4"/>
      <circle cx="10" cy="11" r="3"/>
      <path d="M3 24l7-6 5 4 7-9 8 8"/>
    </g>
  </svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}
