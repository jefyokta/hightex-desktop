import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import "dotenv/config";
import { ServerEndpoint } from "../electron/url/server-endpoint";
import { CategoryFormatCatalog } from "../electron/service/category-format-catalog";
import { CategoryPackageStore } from "../electron/service/category-package-store";
import { CategoryFormat } from "../src/document-engine/category";
import { parseCategoryDirectory } from "../src/utils/category-directory";

export class InstallerCategorySnapshot {
  constructor(
    private readonly server: ServerEndpoint,
    private readonly request: (url: URL, options: RequestInit) => Promise<Response> = fetch,
  ) {}

  private async directory() {
    const response = await this.request(this.server.endpoint("/categories"), {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    if (!response.ok) throw Error(`Category directory returned HTTP ${response.status}`);
    const categories = parseCategoryDirectory(await response.json());
    if (!categories.length) throw Error("The category directory is empty");
    return categories;
  }

  async write(output: string) {
    await mkdir(dirname(output), { recursive: true });
    const work = await mkdtemp(join(dirname(output), ".category-snapshot-"));
    try {
      const packages = new CategoryPackageStore(join(work, "packages"));
      const cache: { state?: CategoryCatalogState } = {};
      const endpoint = this.server.endpoint("/category-formats");
      const catalog = new CategoryFormatCatalog(endpoint, packages, {
        load: () => cache.state,
        save: (state) => { cache.state = state; },
      }, () => {}, this.request);
      const [categories] = await Promise.all([this.directory(), catalog.check()]);
      const entries = [...catalog.advertised()].sort((left, right) => left.categoryId - right.categoryId);
      if (!entries.length) throw Error("Server has no active HXC releases");
      const baselines = catalog.layoutBaselines();
      if (!baselines) throw Error("The server did not provide HXC compatibility metadata");

      const snapshot = join(work, "snapshot");
      const formats = join(snapshot, "category-formats");
      await mkdir(formats, { recursive: true });
      for (const release of entries) {
        const name = `category-${release.categoryId}.hxc`;
        const bytes = await catalog.read(release.digest, release, release.size);
        await CategoryFormat.read(bytes, release);
        await writeFile(join(formats, name), bytes);
      }
      const installerBaselines = baselines.filter((baseline) =>
        CategoryFormatCatalog.matchesLayoutBaseline(entries, baseline),
      );
      const seed = {
        source: endpoint.href,
        latestOnly: cache.state?.latestOnly === true,
        entries,
        baselines: installerBaselines,
      };
      const data = Buffer.from(JSON.stringify(seed), "utf8").toString("hex");
      await writeFile(join(formats, "catalog.sql"), `SELECT CAST(X'${data}' AS TEXT) AS payload;\n`);
      await writeFile(join(snapshot, "category-backup.json"), JSON.stringify({ data: categories }, null, 2) + "\n");
      await rename(snapshot, output);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }
}

if (import.meta.main) {
  const output = process.argv[2];
  if (!output) throw Error("Usage: bun scripts/create-category-snapshot.ts <output-directory>");
  const base = ServerEndpoint.base(process.env.HIGHTEX_MODE !== "production", process.env.LOCAL_SERVER);
  await new InstallerCategorySnapshot(new ServerEndpoint(base)).write(resolve(output));
}
