import { readdir, readFile, lstat } from "node:fs/promises";
import { join } from "node:path";
import { CategoryPackageError } from "../../src/exception/category-package-error";
import { CategorySource } from "../../src/document-engine/category/source";

/** Reads an unpacked HXC source folder into archive-relative POSIX paths. */
export async function readCategorySourceFolder(directory: string): Promise<Record<string, Uint8Array>> {
  const files: Record<string, Uint8Array> = {};
  let total = 0;

  async function walk(current: string, prefix: string) {
    const entries = (await readdir(current)).sort((left, right) =>
      left < right ? -1 : left > right ? 1 : 0,
    );
    for (const name of entries) {
      const absolute = join(current, name);
      const path = prefix ? `${prefix}/${name}` : name;
      const info = await lstat(absolute);
      if (info.isSymbolicLink())
        throw new CategoryPackageError(path, "symbolic links are not supported");
      if (info.isDirectory()) {
        await walk(absolute, path);
        continue;
      }
      if (!info.isFile())
        throw new CategoryPackageError(path, "only regular files are supported");
      if (Object.keys(files).length >= CategorySource.limits.maxFiles)
        throw new CategoryPackageError("archive", "source exceeds the package file limit");
      total += info.size;
      if (total > CategorySource.limits.maxBytes)
        throw new CategoryPackageError("archive", "source exceeds the package size limit");
      files[path] = new Uint8Array(await readFile(absolute));
    }
  }

  await walk(directory, "");
  return files;
}
