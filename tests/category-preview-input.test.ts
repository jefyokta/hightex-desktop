import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { zipSync } from "fflate";
import { resolveCategoryPreviewInput } from "../electron/utilities/category-preview-input";
import { CategoryFormat } from "../src/document-engine/category";
import { CategoryPackageError } from "../src/exception/category-package-error";
import { categoryFixtureFiles } from "./helpers/category-archive.cjs";

async function withFiles(files: Record<string, Uint8Array>, run: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "hightex-category-source-"));
  try {
    for (const [path, bytes] of Object.entries(files)) {
      const absolute = join(dir, ...path.split("/"));
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(absolute, bytes);
    }
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function sourceFiles(categoryId = 1, resourceVersion = "1.0.0") {
  const entries = { ...categoryFixtureFiles(categoryId, resourceVersion) };
  delete entries["manifest.json"];
  return entries;
}

test("resolves a source folder into an in-memory archive", async () => {
  await withFiles(sourceFiles(), async (dir) => {
    const result = await resolveCategoryPreviewInput(dir, {
      categoryId: 3, resourceVersion: "0.5.0",
    });
    expect(result.identity).toMatchObject({ categoryId: 3, resourceVersion: "0.5.0" });
    expect(result.identity.digest).toMatch(/^[a-f0-9]{64}$/);
    const format = await CategoryFormat.read(result.bytes, result.identity);
    expect(format.category.id).toBe(3);

    const defaults = await resolveCategoryPreviewInput(dir, { categoryId: 3 });
    expect(defaults.identity.resourceVersion).toBe("0.0.0-dev");
  });
});

test("resolves a source folder with its own manifest without identity flags", async () => {
  await withFiles(categoryFixtureFiles(2, "2.0.0"), async (dir) => {
    const result = await resolveCategoryPreviewInput(dir);
    expect(result.identity).toMatchObject({ categoryId: 2, resourceVersion: "2.0.0" });
    await expect(resolveCategoryPreviewInput(dir, { categoryId: 2 })).rejects.toThrow(
      "remove category, version, and min-desktop options",
    );
  });
});

test("resolves a packaged archive and keeps identity flags folder-only", async () => {
  await withFiles({}, async (dir) => {
    const file = join(dir, "category-1.hxc");
    await writeFile(file, zipSync(categoryFixtureFiles(1, "1.0.0")));
    const result = await resolveCategoryPreviewInput(file);
    expect(result.identity).toMatchObject({ categoryId: 1, resourceVersion: "1.0.0" });
    await expect(resolveCategoryPreviewInput(file, { categoryId: 1 })).rejects.toThrow(
      "apply only to source folders",
    );
  });
});

test("reports missing paths and missing category ids", async () => {
  await expect(resolveCategoryPreviewInput("/definitely/missing/path.hxc")).rejects.toBeInstanceOf(
    CategoryPackageError,
  );
  await expect(resolveCategoryPreviewInput("/definitely/missing/path.hxc")).rejects.toThrow(
    "path cannot be read",
  );
  await withFiles(sourceFiles(), async (dir) => {
    await expect(resolveCategoryPreviewInput(dir)).rejects.toThrow("requires a category id");
  });
});

test("rejects symbolic links inside a source folder", async () => {
  if (process.platform === "win32") return;
  await withFiles(sourceFiles(), async (dir) => {
    await symlink(join(dir, "format.json"), join(dir, "linked.json"));
    await expect(resolveCategoryPreviewInput(dir, { categoryId: 1 })).rejects.toThrow(
      "HXC linked.json: symbolic links are not supported",
    );
  });
});
