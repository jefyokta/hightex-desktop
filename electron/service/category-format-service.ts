import { app } from "electron";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { CategoryFormatCatalogModel } from "../database/models/category-format-catalog";
import { CategoryFormat } from "../../src/document-engine/category";
import { HasStorage } from "../concerns/has-storage";
import { ServerUrl } from "../url/server-url";
import { LoggerService } from "./logger-service";
import { CategoryFormatCatalog } from "./category-format-catalog";
import { CategoryPackageStore } from "./category-package-store";

export class CategoryFormatService extends HasStorage<Record<string, unknown>> {
  protected storageName = "hightex.category-formats";
  static onChanged?: (categoryId: number) => void;
  private static catalog?: CategoryFormatCatalog;
  private static readonly bundled = new Map<number, Promise<CategoryFormat>>();
  private static packagedCatalog?: ReturnType<typeof CategoryFormatService.readInstallerCatalog>;
  private static model?: CategoryFormatCatalogModel;

  private static get records() {
    if (!this.model) {
      const model = new CategoryFormatCatalogModel();
      model.boot();
      this.model = model;
    }
    return this.model;
  }

  static resources() {
    return join(process.resourcesPath, "category-formats");
  }

  private static get installerCatalog() {
    return this.packagedCatalog ??= this.readInstallerCatalog();
  }

  private static readInstallerCatalog(): {
    entries: CategoryCatalogRevision[];
    latestOnly: boolean;
    baselines: CategoryPackageIdentity[];
  } {
    if (!app.isPackaged) return { entries: [], latestOnly: false, baselines: [] };
    const endpoint = ServerUrl.instance.endpoint("/category-formats").href;
    const id = `${endpoint}#installer`;
    const seed = readFileSync(join(this.resources(), "catalog.sql"), "utf8");
    const seedDigest = createHash("sha256").update(seed).digest("hex");
    const installed = this.records.find(id);
    const unchanged = installed?.seedDigest === seedDigest;
    const snapshot = installed && unchanged ? installed.data : this.records.readInstallerSeed(seed);
    if (!snapshot || typeof snapshot !== "object" || !("source" in snapshot) || snapshot.source !== endpoint)
      throw Error("Installer HXC catalog does not match the configured server");
    if (!("entries" in snapshot) || !("latestOnly" in snapshot) || !("baselines" in snapshot))
      throw Error("Invalid installer HXC catalog");
    const data = {
      source: endpoint,
      entries: CategoryFormatCatalog.parseReleases(snapshot.entries),
      latestOnly: snapshot.latestOnly === true,
      baselines: CategoryFormatCatalog.parseLayoutBaselines(snapshot.baselines),
    };
    if (!unchanged) this.records.create({ id, data, seedDigest });
    return data;
  }

  static async readBundled(categoryId: number): Promise<CategoryPackageArchive | undefined> {
    const { entries, baselines } = this.installerCatalog;
    const identity = entries.find((entry) => entry.categoryId === categoryId);
    if (!identity) return;
    const bytes = await readFile(join(this.resources(), `category-${identity.categoryId}.hxc`));
    const { resourceVersion, digest } = identity;
    return {
      identity: { categoryId, resourceVersion, digest },
      bytes: new Uint8Array(bytes),
      legacyLayout: CategoryFormatCatalog.matchesLayoutBaseline(baselines, identity),
    };
  }

  static async latest(
    categoryId: number,
    previous: CategoryPackageIdentity | undefined,
    progress: (progress: CategoryPackageProgress) => void,
  ) {
    const { entries, latestOnly } = this.installerCatalog;
    const bundled = entries.find((entry) => entry.categoryId === categoryId);
    return this.instanceCatalog.latest(categoryId, previous, bundled, progress, latestOnly);
  }

  static async apply(categoryId: number, digest: string, progress: (progress: CategoryPackageProgress) => void) {
    const { entries } = this.installerCatalog;
    const bundled = entries.find((entry) => entry.categoryId === categoryId);
    const catalog = this.instanceCatalog;
    const release = catalog.advertised().find((entry) => entry.categoryId === categoryId && entry.digest === digest);
    if (bundled && release && CategoryFormatCatalog.compare(release, bundled) <= 0) {
      if (bundled.digest === digest) return;
      throw Error("HXC update conflicts with the installer package or is older");
    }
    await catalog.apply(categoryId, digest, progress);
  }

  static async read(
    digest: string,
    pin: CategoryPackageIdentity,
    progress?: (progress: CategoryPackageProgress) => void,
  ): Promise<CategoryPackageArchive> {
    if (!pin || pin.digest !== digest) throw Error("Invalid HXC pin");
    if (CategoryFormatCatalog.matchesLayoutBaseline(this.installerCatalog.entries, pin)) {
      const bundled = await this.readBundled(pin.categoryId);
      if (bundled) return bundled;
    }
    const catalog = this.instanceCatalog;
    const [bytes, legacyLayout] = await Promise.all([
      catalog.read(digest, pin, undefined, progress),
      catalog.usesLegacyLayout(pin),
    ]);
    return { identity: pin, bytes, legacyLayout };
  }

  static async list(categories: readonly Category[]): Promise<CategoryFormatListItem[]> {
    const catalog = this.instanceCatalog;
    const advertised = new Map(catalog.advertised().map((entry) => [entry.categoryId, entry]));
    const { entries } = this.installerCatalog;
    const installedFormats = await catalog.installed();
    const installed = new Map(installedFormats.map((entry) => [entry.format.identity.categoryId, entry]));
    const directory = new Map(categories.map((entry) => [entry.id, entry]));
    const bundled = new Map(entries.map((entry) => [entry.categoryId, entry]));
    const ids = new Set([...directory.keys(), ...bundled.keys(), ...installed.keys()]);
    return Promise.all(Array.from(ids, async (id) => {
      const baseline = bundled.get(id);
      const local = installed.get(id);
      const directoryEntry = directory.get(id);
      const selectedLocal = local && (!baseline || CategoryFormatCatalog.compare(local.format.identity, baseline) >= 0)
        ? local : undefined;
      const format = selectedLocal?.format ?? (baseline && await this.bundledFormat(baseline));
      const category = format?.category ?? directoryEntry;
      if (!category) throw Error(`Category ${id} has no local format or directory entry`);
      const { name, variant, description, academicScope } = category;
      const release = advertised.get(id);
      return {
        category: { id, name, variant, description, academicScope },
        createdAt: directoryEntry?.created_at ?? undefined,
        directoryUpdatedAt: directoryEntry?.updated_at ?? undefined,
        current: format && {
          identity: format.identity,
          bundled: format.identity.digest === baseline?.digest,
          publishedAt: (selectedLocal ? selectedLocal.publishedAt : baseline?.publishedAt) ??
            (release?.digest === format.identity.digest ? release.publishedAt : undefined),
          downloadedAt: selectedLocal?.downloadedAt,
        },
        update: release && release.digest !== format?.identity.digest &&
          (!format || CategoryFormatCatalog.compare(release, format.identity) >= 0)
          ? { categoryId: id, resourceVersion: release.resourceVersion, digest: release.digest,
            publishedAt: release.publishedAt, minDesktopVersion: release.minDesktopVersion }
          : undefined,
      };
    }));
  }

  private static bundledFormat(identity: CategoryPackageIdentity): Promise<CategoryFormat> {
    const { categoryId } = identity;
    let pending = this.bundled.get(categoryId);
    if (!pending) {
      pending = this.readBundled(categoryId).then((archive) => {
        if (!archive) throw Error(`Bundled category ${categoryId} is missing`);
        return CategoryFormat.read(archive.bytes, archive.identity, archive.legacyLayout);
      }).catch((error) => {
        this.bundled.delete(categoryId);
        throw error;
      });
      this.bundled.set(categoryId, pending);
    }
    return pending;
  }

  static get instanceCatalog() {
    if (!this.catalog) {
      const endpoint = ServerUrl.instance.endpoint("/category-formats");
      const key = endpoint.href;
      const records = this.records;
      if (!records.find(key)) {
        const previous = this.instance().getStorage().get()?.[key];
        if (previous !== undefined) records.create({ id: key, data: previous });
      }
      this.catalog = new CategoryFormatCatalog(
        endpoint,
        new CategoryPackageStore(join(app.getPath("userData"), "category-packages")),
        {
          load: () => records.find(key)?.data,
          save: (data) => { records.create({ id: key, data }); },
        },
        (error) => LoggerService.write(error, "hightex:category-formats"),
        fetch,
        (id) => this.onChanged?.(id),
      );
    }
    return this.catalog;
  }
}
