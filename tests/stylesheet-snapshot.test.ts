import { expect, test } from "bun:test";
import { EditorPDFPresentationChanged } from "../src/exception/editor-pdf-state-error";
import { sha256Text } from "../src/utils/sha256";
import { loadSource } from "./helpers/load-source";

function fixture(replacements: number) {
  let hashes = 0;
  const sheet = (value: number) => ({
    disabled: false,
    href: null,
    media: { mediaText: "" },
    cssRules: [{ cssText: `.sample { color: rgb(${value}, 0, 0); background: url("icon.png"); }` }],
  });
  const document = {
    baseURI: "https://hightex.invalid/",
    documentElement: { className: "" },
    styleSheets: [sheet(0)],
  };
  const { StylesheetSnapshot } = loadSource<
    typeof import("../src/document-engine/resources/stylesheet-snapshot")
  >(
    new URL("../src/document-engine/resources/stylesheet-snapshot.ts", import.meta.url),
    {
      "@/utils/sha256": {
        sha256Text: (text: string) => {
          hashes++;
          return sha256Text(text);
        },
      },
      "@/exception/editor-pdf-state-error": { EditorPDFPresentationChanged },
      "../category": { CategoryFormat: { styleAttribute: "data-hxc-style" } },
    },
    { document, CSSImportRule: class {}, Element: class {} },
  );
  let reads = 0;
  const assets = {
    bytes: "AAAA",
    data: async () => {
      if (++reads <= replacements) document.styleSheets[0] = sheet(reads);
      return "data:image/png;base64," + assets.bytes;
    },
  };
  const create = () => new StylesheetSnapshot(assets, new AbortController().signal, () => undefined);
  return { snapshot: create(), create, document, sheet, assets, reads: () => reads, hashes: () => hashes };
}

test("reuse across captures requires the same resolved assets, appearance and cascade", async () => {
  const { snapshot, create, document, sheet, assets, reads, hashes } = fixture(0);
  const original = await snapshot.layoutFingerprint();
  expect(await create().layoutFingerprint()).toBe(original);
  expect(reads()).toBe(2);
  expect(hashes()).toBe(1);

  assets.bytes = "AAAB";
  const changed = await create().layoutFingerprint();
  expect(changed).not.toBe(original);
  document.documentElement.className = "dark";
  const themed = await create().layoutFingerprint();
  expect(themed).not.toBe(changed);
  document.styleSheets.push(sheet(1));
  const layered = await create().layoutFingerprint();
  expect(layered).not.toBe(themed);
  document.styleSheets.reverse();
  expect(await create().layoutFingerprint()).not.toBe(layered);
  expect(hashes()).toBe(5);
});

test("layout fingerprint reads the new stylesheet revision after a replacement", async () => {
  const { snapshot, reads } = fixture(1);
  await expect(snapshot.layoutFingerprint()).resolves.toBeString();
  expect(reads()).toBe(2);
  expect(await snapshot.styles()).toContain("rgb(1, 0, 0)");
  expect(() => snapshot.assertCurrent()).not.toThrow();
});

test("layout retry is bounded and PDF stylesheet capture still rejects a changed snapshot", async () => {
  const layout = fixture(2);
  await expect(layout.snapshot.layoutFingerprint()).rejects.toBeInstanceOf(EditorPDFPresentationChanged);
  expect(layout.reads()).toBe(2);

  const pdf = fixture(1);
  await expect(pdf.snapshot.styles()).rejects.toBeInstanceOf(EditorPDFPresentationChanged);
  expect(pdf.reads()).toBe(1);
});
