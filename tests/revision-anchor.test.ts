import { expect, test } from "bun:test";
import { readSnapshot } from "../src/review/snapshot-reader";
import {
  matchesDraftBlock,
  selectedQuote,
  revisionLocations,
  resolveRevisionAnchor,
} from "../src/review/revision-anchor";
import { zipSync, strToU8 } from "fflate";

const encode = (value: unknown) => strToU8(JSON.stringify(value));
const file = (text: string) =>
  zipSync({
    "manifest.json": encode({
      format: "json",
      schema_version: 2,
      document: { id: "doc", title: { id: "Thesis" } },
    }),
    "files/chapters/1.json": encode([
      {
        type: "paragraph",
        attrs: { id: "paragraph" },
        content: [{ type: "text", text }],
      },
      {
        type: "imageFigure",
        attrs: { id: "image" },
        content: [{ type: "image", attrs: { src: "image" } }],
      },
    ]),
  });

test("revision anchors identify the original snapshot, path, source identity and quote", async () => {
  const snapshot = await readSnapshot(file("Metode penelitian"), {
    kind: "local",
    filename: "fixture.hightex",
  });
  const locations = revisionLocations(snapshot);
  expect(locations).toHaveLength(2);
  const anchor = locations[0].anchor;
  expect(resolveRevisionAnchor(snapshot, anchor)).toEqual(
    snapshot.chapters[0].content[0],
  );
  expect(
    resolveRevisionAnchor(snapshot, { ...anchor, nodeId: "other" }),
  ).toBeUndefined();
  expect(
    resolveRevisionAnchor(snapshot, { ...anchor, path: [50] }),
  ).toBeUndefined();
  expect(
    resolveRevisionAnchor(snapshot, { ...anchor, quote: "Changed" }),
  ).toBeUndefined();
  const updated = await readSnapshot(file("Metode baru"), {
    kind: "local",
    filename: "fixture.hightex",
  });
  expect(resolveRevisionAnchor(updated, anchor)).toBeUndefined();
  expect(matchesDraftBlock(snapshot.chapters[0].content, anchor)).toBeTrue();
  expect(matchesDraftBlock(updated.chapters[0].content, anchor)).toBeFalse();
  expect(matchesDraftBlock(snapshot.chapters[0].content, { ...anchor, nodeId: undefined })).toBeFalse();
  expect(locations[1].anchor.quote).toBe("imageFigure");
});

test("quotes crossing the UTF-16 limit retain valid Unicode and resolve after transport", async () => {
  const snapshot = await readSnapshot(file("a".repeat(999) + "😀tail"), {
    kind: "local",
    filename: "unicode.hightex",
  });
  const anchor = revisionLocations(snapshot)[0].anchor;
  expect(anchor.quote).toBe("a".repeat(999));
  expect(JSON.parse(JSON.stringify(anchor)).quote).toBe(anchor.quote);
  expect(resolveRevisionAnchor(snapshot, anchor)).toEqual(
    snapshot.chapters[0].content[0],
  );
});

test("ranges are bound to their exact UTF-16 positions across marks and blocks", async () => {
  const snapshot = await readSnapshot(file("A😀 perubahan"), { kind: "local", filename: "text.hightex" });
  const anchor = {
    ...revisionLocations(snapshot)[0].anchor,
    quote: "😀",
    range: { start: { path: [0,0], offset: 1 }, end: { path: [0,0], offset: 3 } },
  };
  expect(resolveRevisionAnchor(snapshot, anchor)).toBeDefined();
  expect(resolveRevisionAnchor(snapshot, { ...anchor, quote: "A" })).toBeUndefined();
  anchor.range.end.offset = 2;
  expect(resolveRevisionAnchor(snapshot, anchor)).toBeUndefined();
  const content = [
    { type: "paragraph", content: [{ type:"text", text:"Bab I" }, { type:"hardBreak" }, { type:"text", text:"Contoh" }] },
    { type: "paragraph", content: [{ type:"text", text:"Akhir" }] },
  ];
  const range = { start: { path: [0,0], offset: 4 }, end: { path: [1,0], offset: 3 } };
  expect(selectedQuote(content, range)).toBe("I\nContoh\nAkh");
  expect(selectedQuote(content, { start: range.end, end: range.start })).toBeUndefined();
});
