import { emptyImageSource, MISSING_IMAGE_SOURCE } from "../src/document-content/image-fallback";
import { expect, test } from "bun:test";
import {
  DEFAULT_IMAGE_WIDTH,
  imageWidth,
} from "../src/document-content/image-size";

test("invalid image widths use the schema default while valid widths survive", () => {
  for (const value of [
    null,
    undefined,
    "",
    "bad",
    0,
    -1,
    NaN,
    Infinity,
    {},
    true,
  ])
    expect(imageWidth(value)).toBe(DEFAULT_IMAGE_WIDTH);
  expect(DEFAULT_IMAGE_WIDTH).toBe(200);
  for (const value of [50, 400, "800"])
    expect(imageWidth(value)).toBe(Number(value));
});

test("empty figures reserve height independently of stored width and have no missing-file warning", () => {
  for (const width of [160, 200, 320]) {
    const src = emptyImageSource(width);
    expect(src).not.toBe(MISSING_IMAGE_SOURCE);
    expect(decodeURIComponent(src)).toContain(`width="${width}" height="200"`);
    expect(decodeURIComponent(src)).not.toContain("Gambar tidak tersedia");
  }
});
