import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_IMPORT_LIMITS } from "@hightex/importer";
import { CategoryFormat } from "../../src/document-engine/category";

/** Local immutable package files. A caller owns catalog selection and document pins. */
export class CategoryPackageStore {
  constructor(private readonly directory: string) {}

  async install(identity: CategoryPackageIdentity, input: Uint8Array): Promise<void> {
    const destination = this.path(identity.digest);
    const bytes = new Uint8Array(input);
    await CategoryFormat.readArchive(bytes, identity);
    await mkdir(this.directory, { recursive: true });
    const temporary = join(this.directory, `${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, bytes, { flag: "wx" });
      await rename(temporary, destination);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async read(digest: string): Promise<Uint8Array> {
    const path = this.path(digest);
    const info = await stat(path);
    if (!info.isFile() || info.size > DEFAULT_IMPORT_LIMITS.maxArchiveBytes)
      throw Error("Invalid stored HXC archive size");
    return new Uint8Array(await readFile(path));
  }

  async open(identity: CategoryPackageIdentity) {
    const pin = { ...identity };
    return CategoryFormat.readArchive(await this.read(pin.digest), pin);
  }

  async readVerified(identity: CategoryPackageIdentity): Promise<Uint8Array> {
    const bytes = await this.read(identity.digest);
    await CategoryFormat.readArchive(bytes, identity);
    return bytes;
  }

  async savedAt(digest: string): Promise<string | undefined> {
    const info = await stat(this.path(digest)).catch(() => undefined);
    return info?.isFile() ? info.mtime.toISOString() : undefined;
  }

  async remove(digest: string): Promise<void> {
    await rm(this.path(digest), { force: true });
  }

  private path(digest: string): string {
    if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest))
      throw Error("Invalid HXC SHA-256 digest");
    return join(this.directory, `${digest}.hxc`);
  }
}
