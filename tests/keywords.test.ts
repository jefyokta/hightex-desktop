import { expect, test } from "bun:test";
import { strFromU8, strToU8, zipSync } from "fflate";
import { CategoryFormat } from "../src/document-engine/category";
import { CategoryFormatReader } from "../src/document-engine/category/format";
import { CategoryFieldResolver } from "../src/document-engine/category/fields";
import { withKeyword } from "../src/utils/keywords";
import { categoryFixtureFiles } from "./helpers/category-archive.cjs";

async function readFormat(keywords?: unknown) {
  const files = categoryFixtureFiles();
  const format = JSON.parse(strFromU8(files["format.json"]));
  files["format.json"] = strToU8(JSON.stringify({ ...format, keywords }));
  files["settings.json"] = strToU8(JSON.stringify({
    fields: {
      local: { type: "text-list", from: ["document.keywords.indonesian"] },
      other: { type: "text-list", from: ["document.keywords.english"] },
      staticList: { type: "text-list", from: ["category.list", "document.keywords.english"] },
    },
    values: { list: ["Z", "A"] },
  }));
  const bytes = zipSync(files, { level: 0 });
  const archive = await CategoryFormat.readArchive(bytes, await CategoryFormat.identify(bytes));
  return CategoryFormatReader.fromArchive(archive);
}

test("HXC orders only resolved document keywords, keeping the original for manual formats", async () => {
  const keywords = {
    indonesian: ["Zebra", "_Basis_ data", "angka", "basis Data"],
    english: ["Zinc", "biology", "Alert"],
  };
  const original = structuredClone(keywords);
  const data = { document: { keywords }, profile: {}, print: { inFrame: false } } as CategoryDocumentFields;
  for (const option of [undefined, {}, { autoOrder: true }, { autoOrder: false }]) {
    const resolver = new CategoryFieldResolver(await readFormat(option), data);
    expect(resolver.resolve()).toEqual({
      local: option?.autoOrder === false ? original.indonesian : ["angka", "_Basis_ data", "basis Data", "Zebra"],
      other: option?.autoOrder === false ? original.english : ["Alert", "biology", "Zinc"],
      staticList: ["Z", "A"],
    });
    expect(resolver.resolveDetails().other.editableSource).toBe("document.keywords.english");
    expect(keywords).toEqual(original);
  }
});

test("HXC rejects malformed keyword options at the package boundary", async () => {
  for (const option of [true, { autoOrder: "false" }, { autoSort: true }])
    await expect(readFormat(option)).rejects.toThrow("keywords");
});

test("pending keyword input is trimmed, deduplicated and capped without changing existing arrays", () => {
  const values = ["Data", "B", "C", "D"];
  expect(withKeyword(values, "  dAtA ")).toBe(values);
  expect(withKeyword(values, " ")).toBe(values);
  const full = withKeyword(values, "  Fifth ");
  expect(full).toEqual([...values, "Fifth"]);
  expect(withKeyword(full, "Extra")).toBe(full);
  expect(values).toHaveLength(4);
});
