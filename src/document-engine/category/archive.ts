import { DEFAULT_IMPORT_LIMITS } from "@hightex/importer";
import { unzipSync } from "fflate";
import { sha256Bytes } from "../../utils/sha256";
import { CategoryPackageError } from "../../exception/category-package-error";
import { CategoryDesktopVersion } from "./desktop-version";

const manifestPath = "manifest.json";
const limits = DEFAULT_IMPORT_LIMITS;
const utf8 = new TextDecoder("utf-8", { fatal: true });

/** Owns the verified files of one archive. */
export class CategoryArchive {
  private constructor(
    readonly manifest: CategoryPackageManifest,
    readonly identity: CategoryPackageIdentity,
    private readonly files: Readonly<Record<string, Uint8Array>>,
    readonly legacyLayout: boolean,
  ) {}

  bytes(path: string): Uint8Array {
    return new Uint8Array(CategoryArchive.file(this.files, path));
  }

  text(path: string): string {
    return CategoryArchive.decode(CategoryArchive.file(this.files, path), path);
  }

  private static file(files: Readonly<Record<string, Uint8Array>>, path: string): Uint8Array {
    if (!Object.prototype.hasOwnProperty.call(files, path))
      throw new CategoryPackageError(path, "file is missing");
    return files[path];
  }

  private static decode(contents: Uint8Array, path: string): string {
    try {
      return utf8.decode(contents);
    } catch (cause) {
      throw new CategoryPackageError(path, "expected UTF-8 text", cause);
    }
  }

  static async read(
    bytes: Uint8Array,
    pin?: CategoryPackageIdentity,
    legacyLayout = false,
  ): Promise<CategoryArchive> {
    if (!bytes.byteLength || bytes.byteLength > limits.maxArchiveBytes)
      throw new CategoryPackageError("archive", "archive size is outside the supported range");
    const archive = new Uint8Array(bytes);
    const digest = await sha256Bytes(archive);
    if (pin && digest !== pin.digest)
      throw new CategoryPackageError("archive", "SHA-256 does not match the pinned digest");
    const files = this.readFiles(archive);
    const manifest = this.readManifest(this.decode(this.file(files, manifestPath), manifestPath));
    if (
      pin &&
      (manifest.categoryId !== pin.categoryId ||
        manifest.resourceVersion !== pin.resourceVersion)
    )
      throw new CategoryPackageError(manifestPath, "category or revision does not match the pin");
    const declared = new Set([manifestPath, manifest.entrypoint, ...manifest.assets]);
    for (const path of Object.keys(files))
      if (!declared.delete(path)) throw new CategoryPackageError(path, "file is not declared");
    if (declared.size)
      throw new CategoryPackageError(declared.values().next().value ?? manifestPath, "declared file is missing");
    const identity = { categoryId: manifest.categoryId, resourceVersion: manifest.resourceVersion, digest };
    CategoryDesktopVersion.assert(identity, manifest.minDesktopVersion);
    return new CategoryArchive(manifest, Object.freeze(identity), files, legacyLayout);
  }

  static isPath(path: string): boolean {
    return path
      .split("/")
      .every((part) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part));
  }

  private static validPath(path: string): boolean {
    return CategoryArchive.isPath(path);
  }

  private static readFiles(bytes: Uint8Array): Record<string, Uint8Array> {
    const sizes = new Map<string, number>();
    let total = 0;
    let compressed = 0;
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes, {
        filter(entry) {
          const directory = entry.name.endsWith("/");
          const path = directory ? entry.name.slice(0, -1) : entry.name;
          if (!CategoryArchive.validPath(path) || sizes.has(path))
            throw new CategoryPackageError(path, "invalid or duplicate ZIP entry path");
          total += entry.originalSize;
          compressed += entry.size;
          if (
            sizes.size >= limits.maxEntries ||
            compressed > bytes.byteLength ||
            entry.originalSize > limits.maxEntryBytes ||
            total > limits.maxUncompressedBytes
          )
            throw new CategoryPackageError(path, "archive entries exceed the size limit");
          if (
            (directory && entry.originalSize) ||
            (!entry.compression && entry.size !== entry.originalSize)
          )
            throw new CategoryPackageError(path, "invalid entry size");
          sizes.set(path, entry.originalSize);
          return !directory;
        },
      });
    } catch (cause) {
      if (cause instanceof CategoryPackageError) throw cause;
      throw new CategoryPackageError("archive", "cannot read ZIP entries", cause);
    }
    for (const [path, bytes] of Object.entries(files))
      if (bytes.byteLength !== sizes.get(path))
        throw new CategoryPackageError(path, "entry size does not match the archive directory");
    return files;
  }

  private static readManifest(source: string): CategoryPackageManifest {
    let value: unknown;
    try {
      value = JSON.parse(source);
    } catch (cause) {
      throw new CategoryPackageError(manifestPath, "invalid JSON", cause);
    }
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new CategoryPackageError(manifestPath, "expected an object");
    const { format, schemaVersion, categoryId, resourceVersion, minDesktopVersion, entrypoint, assets } =
      value as Record<string, unknown>;
    if (format !== "hightex-category" || schemaVersion !== 1)
      throw new CategoryPackageError(manifestPath, "unsupported format or schema version");
    if (
      typeof categoryId !== "number" ||
      !Number.isSafeInteger(categoryId) ||
      categoryId < 1
    )
      throw new CategoryPackageError(manifestPath, "categoryId must be a positive integer");
    if (typeof resourceVersion !== "string" || !resourceVersion.trim())
      throw new CategoryPackageError(manifestPath, "resourceVersion is required");
    if (minDesktopVersion !== undefined && !CategoryDesktopVersion.isMinimum(minDesktopVersion))
      throw new CategoryPackageError(manifestPath, "minDesktopVersion must be a stable Desktop version");
    if (
      typeof entrypoint !== "string" ||
      !CategoryArchive.validPath(entrypoint) ||
      !entrypoint.endsWith(".json")
    )
      throw new CategoryPackageError(manifestPath, "entrypoint must refer to a JSON file");
    if (
      !Array.isArray(assets) ||
      !assets.every((path): path is string => typeof path === "string" && CategoryArchive.validPath(path))
    )
      throw new CategoryPackageError(manifestPath, "assets must contain relative file paths");
    const paths = [manifestPath, entrypoint, ...assets];
    if (new Set(paths).size !== paths.length)
      throw new CategoryPackageError(manifestPath, "entrypoint and asset paths must be distinct");
    return Object.freeze({
      categoryId,
      resourceVersion,
      ...(minDesktopVersion && { minDesktopVersion }),
      entrypoint,
      assets: Object.freeze(assets),
    });
  }
}
