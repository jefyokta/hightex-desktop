import { readFile, stat } from "node:fs/promises";
import { CategoryFormat } from "../../src/document-engine/category";
import { CategorySource } from "../../src/document-engine/category/source";
import { CategoryPackageError } from "../../src/exception/category-package-error";
import { readCategorySourceFolder } from "./category-source-folder";

export interface CategoryPreviewInputOptions {
  readonly categoryId?: number;
  readonly resourceVersion?: string;
  readonly minDesktopVersion?: string;
}

export interface CategoryPreviewInput {
  readonly identity: CategoryPackageIdentity;
  readonly bytes: Uint8Array;
}

const devVersion = "0.0.0-dev";

function archiveIdentityOptions(options: CategoryPreviewInputOptions) {
  return options.categoryId !== undefined ||
    options.resourceVersion !== undefined ||
    options.minDesktopVersion !== undefined;
}

/** Resolves a .hxc archive or unpacked source folder without writing any package. */
export async function resolveCategoryPreviewInput(
  path: string,
  options: CategoryPreviewInputOptions = {},
): Promise<CategoryPreviewInput> {
  let info;
  try {
    info = await stat(path);
  } catch (cause) {
    throw new CategoryPackageError(path, "path cannot be read", cause);
  }

  if (info.isDirectory()) {
    let files: Record<string, Uint8Array>;
    try {
      files = await readCategorySourceFolder(path);
    } catch (cause) {
      if (cause instanceof CategoryPackageError) throw cause;
      throw new CategoryPackageError(path, "source folder cannot be read", cause);
    }
    if (Object.prototype.hasOwnProperty.call(files, "manifest.json")) {
      if (archiveIdentityOptions(options))
        throw new CategoryPackageError(
          "manifest.json",
          "remove category, version, and min-desktop options for a folder with manifest.json",
        );
      const packageSource = await CategorySource.readArchive(files);
      return { identity: packageSource.identity, bytes: packageSource.bytes };
    }
    if (options.categoryId === undefined)
      throw new CategoryPackageError("manifest.json", "source folder requires a category id");
    const packageSource = await CategorySource.read(files, {
      categoryId: options.categoryId,
      resourceVersion: options.resourceVersion ?? devVersion,
      minDesktopVersion: options.minDesktopVersion,
    });
    return { identity: packageSource.identity, bytes: packageSource.bytes };
  }

  if (!info.isFile()) throw new CategoryPackageError(path, "expected a file or directory");
  if (archiveIdentityOptions(options))
    throw new CategoryPackageError(path, "category, version, and min-desktop options apply only to source folders");
  if (info.size > CategorySource.limits.maxBytes)
    throw new CategoryPackageError("archive", "archive size is outside the supported range");
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(path));
  } catch (cause) {
    throw new CategoryPackageError(path, "archive cannot be read", cause);
  }
  const identity = await CategoryFormat.identify(bytes);
  return { identity, bytes };
}
