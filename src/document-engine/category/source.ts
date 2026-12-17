import { strToU8, zipSync, type Zippable } from "fflate";
import { CategoryPackageError } from "../../exception/category-package-error";
import { CategoryFormat } from ".";
import { CategoryArchive } from "./archive";

export interface CategorySourceIdentity {
  readonly categoryId: number;
  readonly resourceVersion: string;
  readonly minDesktopVersion?: string;
}

export interface CategorySourcePackage {
  readonly bytes: Uint8Array;
  readonly identity: CategoryPackageIdentity;
  readonly manifest: CategoryPackageManifest;
}

const limits = { maxFiles: 200, maxBytes: 8 * 1024 * 1024 } as const;
const fixedTime = new Date(1980, 0, 1, 0, 0, 0);

function comparePaths(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Turns an unpacked HXC source folder into validated archive bytes in memory. */
export class CategorySource {
  static readonly limits = limits;

  private static validate(files: Readonly<Record<string, Uint8Array>>) {
    if (Object.keys(files).length > limits.maxFiles)
      throw new CategoryPackageError("archive", "source exceeds the package file limit");
    let total = 0;
    for (const [path, bytes] of Object.entries(files)) {
      if (!CategoryArchive.isPath(path)) throw new CategoryPackageError(path, "invalid path");
      total += bytes.byteLength;
    }
    if (total > limits.maxBytes)
      throw new CategoryPackageError("archive", "source exceeds the package size limit");
  }

  private static zip(entries: Readonly<Record<string, Uint8Array>>, first: readonly string[]) {
    const paths = Object.keys(entries).sort((left, right) => {
      const leftIndex = first.indexOf(left) , rightIndex = first.indexOf(right);
      if (leftIndex !== -1 || rightIndex !== -1)
        return (leftIndex === -1 ? first.length : leftIndex) - (rightIndex === -1 ? first.length : rightIndex);
      return comparePaths(left, right);
    });
    const zippable: Zippable = {};
    for (const path of paths) zippable[path] = [entries[path], { mtime: fixedTime }];
    const bytes = zipSync(zippable, { level: 6 });
    if (bytes.byteLength > limits.maxBytes)
      throw new CategoryPackageError("archive", "package exceeds the size limit");
    return bytes;
  }

  static async read(
    files: Readonly<Record<string, Uint8Array>>,
    identity: CategorySourceIdentity,
  ): Promise<CategorySourcePackage> {
    if (Object.prototype.hasOwnProperty.call(files, "manifest.json"))
      throw new CategoryPackageError("manifest.json", "source folder must not include a manifest");
    CategorySource.validate(files);
    const manifest = JSON.stringify({
      format: "hightex-category",
      schemaVersion: 1,
      categoryId: identity.categoryId,
      resourceVersion: identity.resourceVersion,
      ...(identity.minDesktopVersion !== undefined && { minDesktopVersion: identity.minDesktopVersion }),
      entrypoint: "format.json",
      assets: Object.keys(files).filter((path) => path !== "format.json").sort(comparePaths),
    });
    const bytes = CategorySource.zip({ ...files, "manifest.json": strToU8(manifest) }, ["manifest.json"]);
    const digest = await CategoryFormat.identify(bytes);
    const format = await CategoryFormat.read(bytes, digest);
    return { bytes, identity: digest, manifest: format.archive.manifest };
  }

  static async readArchive(
    files: Readonly<Record<string, Uint8Array>>,
  ): Promise<CategorySourcePackage> {
    if (!Object.prototype.hasOwnProperty.call(files, "manifest.json"))
      throw new CategoryPackageError("manifest.json", "file is missing");
    CategorySource.validate(files);
    const bytes = CategorySource.zip(files, ["manifest.json"]);
    const digest = await CategoryFormat.identify(bytes);
    const format = await CategoryFormat.read(bytes, digest);
    return { bytes, identity: digest, manifest: format.archive.manifest };
  }
}
