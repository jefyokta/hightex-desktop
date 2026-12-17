import { expect, test } from "bun:test";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { CategoryDesktopVersion } from "../src/document-engine/category/desktop-version";
import { CategorySource } from "../src/document-engine/category/source";
import {
  CategoryDesktopUpdateRequired,
  CategoryPackageError,
} from "../src/exception/category-package-error";
import { categoryFixtureFiles } from "./helpers/category-archive.cjs";

function sourceFiles(categoryId = 1, resourceVersion = "1.0.0") {
  const entries = { ...categoryFixtureFiles(categoryId, resourceVersion) };
  delete entries["manifest.json"];
  return entries;
}

const identity = { categoryId: 1, resourceVersion: "1.2.3" };

test("source folders build a deterministic archive in server manifest order", async () => {
  const files = sourceFiles();
  const first = await CategorySource.read(files, identity);
  const second = await CategorySource.read(files, identity);

  expect(first.identity).toMatchObject({ categoryId: 1, resourceVersion: "1.2.3" });
  expect(first.identity.digest).toMatch(/^[a-f0-9]{64}$/);
  expect(second.identity.digest).toBe(first.identity.digest);
  expect(second.bytes).toEqual(first.bytes);

  const entries = unzipSync(first.bytes);
  const names = Object.keys(entries);
  expect(names[0]).toBe("manifest.json");
  expect(names.slice(1)).toEqual([...names.slice(1)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));

  const manifestText = strFromU8(entries["manifest.json"]);
  const manifest = JSON.parse(manifestText);
  expect(Object.keys(manifest)).toEqual([
    "format", "schemaVersion", "categoryId", "resourceVersion", "entrypoint", "assets",
  ]);
  expect(manifest.assets).toEqual(
    Object.keys(files).filter((path) => path !== "format.json").sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  expect(manifestText).toBe(JSON.stringify(manifest));

  const view = new DataView(first.bytes.buffer, first.bytes.byteOffset);
  expect(view.getUint16(10, true)).toBe(0);
  expect(view.getUint16(12, true)).toBe(0x0021);
});

test("source archives include the optional minimum desktop version", async () => {
  const result = await CategorySource.read(sourceFiles(), { ...identity, minDesktopVersion: "1.0.0" });
  expect(result.manifest.minDesktopVersion).toBe("1.0.0");
  const manifest = JSON.parse(strFromU8(unzipSync(result.bytes)["manifest.json"]));
  expect(Object.keys(manifest)).toContain("minDesktopVersion");
});

test("source folders reject invalid and undeclared entries", async () => {
  const files = sourceFiles();
  await expect(
    CategorySource.read({ ...files, ".hidden": strToU8("x") }, identity),
  ).rejects.toThrow("HXC .hidden: invalid path");
  await expect(
    CategorySource.read({ ...files, "bad name.txt": strToU8("x") }, identity),
  ).rejects.toThrow("HXC bad name.txt: invalid path");
  await expect(
    CategorySource.read({ ...files, "manifest.json": strToU8("{}") }, identity),
  ).rejects.toThrow("must not include a manifest");
  const withoutFormat = { ...files };
  delete withoutFormat["format.json"];
  await expect(CategorySource.read(withoutFormat, identity)).rejects.toThrow(
    "HXC format.json: declared file is missing",
  );
});

test("source folders enforce the publish limits before archiving", async () => {
  const files = sourceFiles();
  const tooMany: Record<string, Uint8Array> = { "format.json": files["format.json"] };
  for (let index = 0; index <= CategorySource.limits.maxFiles; index++)
    tooMany[`asset-${index}.txt`] = strToU8("x");
  await expect(CategorySource.read(tooMany, identity)).rejects.toThrow("file limit");

  const tooBig = { ...files, "asset.bin": new Uint8Array(CategorySource.limits.maxBytes + 1) };
  await expect(CategorySource.read(tooBig, identity)).rejects.toThrow("size limit");
});

test("source folders reuse the runtime category validator", async () => {
  const files = sourceFiles();
  const format = JSON.parse(strFromU8(files["format.json"]));
  format.print.styles = ["missing.css"];
  await expect(
    CategorySource.read({ ...files, "format.json": strToU8(JSON.stringify(format)) }, identity),
  ).rejects.toThrow("HXC missing.css: file is missing");

  const entries = categoryFixtureFiles();
  const invalid = JSON.parse(strFromU8(entries["format.json"]));
  invalid.navigation = invalid.navigation.filter((entry: { id: string }) => entry.id !== "6");
  const invalidFiles = { ...entries };
  delete invalidFiles["manifest.json"];
  invalidFiles["format.json"] = strToU8(JSON.stringify(invalid));
  await expect(CategorySource.read(invalidFiles, identity)).rejects.toThrow(
    "HXC format.json: unknown print chapter 6",
  );
});

test("source folders reject a minimum version newer than this desktop", async () => {
  await expect(
    CategorySource.read(sourceFiles(), { ...identity, minDesktopVersion: "999.0.0" }),
  ).rejects.toBeInstanceOf(CategoryDesktopUpdateRequired);
  expect(CategoryDesktopVersion.isMinimum("999.0.0")).toBe(true);
});

test("source archives keep manifest identity and validate their own file set", async () => {
  const entries = categoryFixtureFiles(2, "2.0.0");
  const result = await CategorySource.readArchive(entries);
  expect(result.identity).toMatchObject({ categoryId: 2, resourceVersion: "2.0.0" });
  const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
  expect(result.manifest.assets).toEqual(manifest.assets);

  const undeclared = { ...entries, "extra.html": strToU8("<section>x</section>") };
  await expect(CategorySource.readArchive(undeclared)).rejects.toBeInstanceOf(CategoryPackageError);
  await expect(CategorySource.readArchive({ "format.json": entries["format.json"] })).rejects.toThrow(
    "HXC manifest.json: file is missing",
  );
});
