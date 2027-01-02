import { CategoryPackageStore } from "./category-package-store";
import { desktopVersionHeaders } from "../clients/desktop-headers";
import { CategoryFormat } from "../../src/document-engine/category";
import { CategoryDesktopVersion } from "../../src/document-engine/category/desktop-version";
import { CategoryDesktopUpdateRequired } from "../../src/exception/category-package-error";

const maxArchiveBytes = 8 * 1024 * 1024;

/** Select the current release for new documents and recover existing pins by digest. */
export class CategoryFormatCatalog {
  private refreshing?: Promise<void>;
  private checkedAt = 0;
  private readonly applying = new Map<string, {
    promise: Promise<void>;
    listeners: Set<(progress: CategoryPackageProgress) => void>;
    progress?: CategoryPackageProgress;
  }>();

  constructor(
    private readonly endpoint: URL,
    private readonly packages: CategoryPackageStore,
    private readonly cache: CategoryCatalogCache,
    private readonly onRefreshError: (error: unknown) => void,
    private readonly request: (url: URL, options: RequestInit) => Promise<Response> = fetch,
    private readonly onChanged?: (categoryId: number) => void,
  ) {}

  private readonly windows = new Map<number, CategoryPackageIdentity>();
  private readonly retired = new Set<string>();

  async hold(windowId: number, pin?: CategoryPackageIdentity) {
    const previous = this.windows.get(windowId);
    if (pin) {
      if (!CategoryFormatCatalog.isIdentity(pin)) throw Error("Invalid HXC pin");
      this.windows.set(windowId, pin);
    } else {
      this.windows.delete(windowId);
    }
    if (previous && this.retired.has(previous.digest)) await this.retire(previous.digest);
  }

  categoryFor(windowId: number) {
    return this.windows.get(windowId)?.categoryId;
  }

  private retained(digest: string) {
    return Array.from(this.windows.values()).some((pin) => pin.digest === digest);
  }

  private async retire(digest: string) {
    if (this.retained(digest)) {
      this.retired.add(digest);
      return;
    }
    this.retired.delete(digest);
    if (!this.cached().applied.some((entry) => entry.digest === digest))
      await this.packages.remove(digest).catch(this.onRefreshError);
  }

  check() {
    return this.refreshing ??= this.refresh().finally(() => {
      this.checkedAt = Date.now();
      this.refreshing = undefined;
    });
  }

  async latest(
    categoryId: number,
    previous: CategoryPackageIdentity | undefined,
    baseline: CategoryCatalogRevision | undefined,
    progress: (progress: CategoryPackageProgress) => void,
    bundledLatestOnly = false,
    retry = true,
  ): Promise<CategoryFormatResolution> {
    if (previous && (previous.categoryId !== categoryId || !CategoryFormatCatalog.isIdentity(previous)))
      return { status: "blocked", identity: previous, reason: "conflict" };
    let state = this.cached();
    const canUseBundle = bundledLatestOnly && baseline && previous && CategoryFormatCatalog.compare(baseline, previous) >= 0;
    // Wait for a first lookup only when an incoming revision cannot use the installer.
    if (previous && !canUseBundle && !this.checkedAt && !state.releases.length && !state.applied.length) {
      await this.check().catch(() => {});
      state = this.cached();
    } else if (this.refreshing || Date.now() - this.checkedAt > 60_000) {
      void this.check().catch(() => {});
    }
    if (!(state.latestOnly ?? bundledLatestOnly)) return { status: "legacy" };
    let advertised = state.releases.find((release) => release.categoryId === categoryId);
    const local = (state: CategoryCatalogState) => {
      const installed = state.applied.find((release) => release.categoryId === categoryId);
      return baseline && (!installed || CategoryFormatCatalog.compare(baseline, installed) > 0) ? baseline : installed;
    };
    let installed = local(state);
    if ((!installed && !advertised) || (previous && (!installed || CategoryFormatCatalog.compare(previous, installed) > 0) &&
      (!advertised || CategoryFormatCatalog.compare(previous, advertised) > 0))) {
      await this.check().catch(() => {});
      state = this.cached();
      if (!(state.latestOnly ?? bundledLatestOnly)) return { status: "legacy" };
      advertised = state.releases.find((release) => release.categoryId === categoryId);
      installed = local(state);
    }
    if (installed && advertised && CategoryFormatCatalog.compare(advertised, installed) === 0 && advertised.digest !== installed.digest)
      return { status: "blocked", identity: advertised, reason: "conflict" };
    const selected = advertised && (!installed || CategoryFormatCatalog.compare(advertised, installed) >= 0)
      ? advertised : installed;
    if (!selected) return previous
      ? { status: "blocked", identity: previous, reason: "download" }
      : { status: "ready" };
    if (baseline && CategoryFormatCatalog.compare(selected, baseline) === 0 && selected.digest !== baseline.digest)
      return { status: "blocked", identity: selected, reason: "conflict" };
    if (previous) {
      const order = CategoryFormatCatalog.compare(selected, previous);
      if (order < 0) return { status: "blocked", identity: previous, reason: "older" };
      if (order === 0 && selected.digest !== previous.digest)
        return { status: "blocked", identity: previous, reason: "conflict" };
    }
    try {
      CategoryDesktopVersion.assert(selected, selected.minDesktopVersion);
      if (selected.digest !== baseline?.digest) {
        if (selected === advertised && installed?.digest !== advertised.digest)
          await this.apply(categoryId, selected.digest, progress);
        else
          await this.read(selected.digest, selected, undefined, progress);
      }
      const { resourceVersion, digest } = selected;
      return { status: "ready", identity: { categoryId, resourceVersion, digest } };
    } catch (error) {
      if (error instanceof CategoryDesktopUpdateRequired)
        return { status: "blocked", identity: error.identity, reason: "desktop-version", minDesktopVersion: error.minDesktopVersion };
      if (retry) {
        await this.check().catch(() => {});
        const updated = this.cached().releases.find((release) => release.categoryId === categoryId);
        if (updated && CategoryFormatCatalog.compare(updated, selected) > 0)
          return this.latest(categoryId, previous, baseline, progress, bundledLatestOnly, false);
      }
      return { status: "blocked", identity: selected, reason: "download" };
    }
  }

  static compare(left: CategoryPackageIdentity, right: CategoryPackageIdentity) {
    const parts = (value: string) => value.match(/^(\d+\.\d+\.\d+)(?:-(.+))?$/)?.slice(1) ?? [value];
    const [leftCore, leftPreview] = parts(left.resourceVersion);
    const [rightCore, rightPreview] = parts(right.resourceVersion);
    return leftCore.localeCompare(rightCore, "en", { numeric: true }) ||
      Number(!leftPreview) - Number(!rightPreview) ||
      (leftPreview ?? "").localeCompare(rightPreview ?? "", "en", { numeric: true });
  }

  advertised() {
    return this.cached().releases;
  }

  layoutBaselines() {
    return this.cached().layoutBaselines;
  }

  async usesLegacyLayout(identity: CategoryPackageIdentity) {
    if (!this.layoutBaselines() && !this.checkedAt) await this.check().catch(() => {});
    return CategoryFormatCatalog.matchesLayoutBaseline(this.layoutBaselines() ?? [], identity);
  }

  static matchesLayoutBaseline(baselines: readonly CategoryPackageIdentity[], identity: CategoryPackageIdentity) {
    return baselines.some(({ categoryId, resourceVersion, digest }) =>
      categoryId === identity.categoryId && resourceVersion === identity.resourceVersion && digest === identity.digest);
  }

  static parseLayoutBaselines(value: unknown): CategoryPackageIdentity[] {
    if (!Array.isArray(value) || !value.every((entry) => this.isIdentity(entry)))
      throw Error("Invalid HXC compatibility revisions");
    return value.map(({ categoryId, resourceVersion, digest }) => ({ categoryId, resourceVersion, digest }));
  }

  pending(categoryId: number, previous?: CategoryPackageIdentity) {
    const state = this.cached();
    if (!state.latestOnly) return undefined;
    const release = [...state.releases, ...state.applied]
      .filter((entry) => entry.categoryId === categoryId)
      .sort((a, b) => CategoryFormatCatalog.compare(b, a))[0];
    if (release && (!previous || CategoryFormatCatalog.compare(release, previous) > 0)) {
      const { resourceVersion, digest, minDesktopVersion } = release;
      return { categoryId, resourceVersion, digest, ...(minDesktopVersion && { minDesktopVersion }) };
    }
  }

  apply(
    categoryId: number,
    digest: string,
    progress?: (progress: CategoryPackageProgress) => void,
  ) {
    const pending = this.applying.get(digest);
    if (pending) {
      if (progress) {
        pending.listeners.add(progress);
        if (pending.progress) progress(pending.progress);
      }
      return pending.promise;
    }
    const listeners = new Set(progress ? [progress] : []);
    const operation = {
      listeners,
      progress: undefined as CategoryPackageProgress | undefined,
      promise: this.install(categoryId, digest, (event) => {
        operation.progress = event;
        for (const listener of listeners) listener(event);
      }).finally(() => this.applying.delete(digest)),
    };
    this.applying.set(digest, operation);
    return operation.promise;
  }

  private async install(categoryId: number, digest: string, progress?: (progress: CategoryPackageProgress) => void) {
    const selected = this.advertised().find((item) =>
      item.categoryId === categoryId && item.digest === digest,
    );
    if (!selected) throw Error("HXC release is no longer available");
    const stateBefore = this.cached();
    const applied = stateBefore.applied.find((entry) => entry.categoryId === categoryId);
    if (stateBefore.latestOnly && applied &&
      (CategoryFormatCatalog.compare(selected, applied) < 0 ||
        (CategoryFormatCatalog.compare(selected, applied) === 0 && selected.digest !== applied.digest)))
      throw Error("HXC update would replace an installed revision with an incompatible revision");
    const { resourceVersion, size, publishedAt, minDesktopVersion } = selected;
    const pin = { categoryId, resourceVersion, digest };
    const bytes = await this.read(digest, pin, size, progress);
    await CategoryFormat.read(bytes, pin);
    await this.refreshing?.catch(() => {});
    const state = this.cached();
    if (!state.releases.some((entry) => entry.categoryId === categoryId && entry.digest === digest))
      throw Error("HXC release changed while downloading");
    const superseded = state.applied.find((entry) =>
      entry.categoryId === categoryId && entry.digest !== digest,
    );
    this.cache.save({
      ...state,
      applied: [
        ...state.applied.filter((entry) => entry.categoryId !== categoryId),
        { ...pin, publishedAt, ...(minDesktopVersion && { minDesktopVersion }) },
      ],
    });
    if (state.latestOnly && superseded) await this.retire(superseded.digest);
    this.onChanged?.(categoryId);
  }

  async available(categoryId: number): Promise<CategoryPackageIdentity | undefined> {
    const release = this.cached().applied.find((item) => item.categoryId === categoryId);
    return release && (await this.openApplied(release))?.identity;
  }

  async installed() {
    const { applied, releases } = this.cached();
    const entries = await Promise.all(applied.map(async (release) => {
      const format = await this.openApplied(release);
      if (!format) return [];
      const publishedAt = release.publishedAt ??
        releases.find(({ digest }) => digest === release.digest)?.publishedAt;
      const downloadedAt = await this.packages.savedAt(release.digest);
      return [{ format, publishedAt, downloadedAt }];
    }));
    return entries.flat();
  }

  private async openApplied(release: CategoryPackageIdentity): Promise<CategoryFormat | undefined> {
    try {
      return CategoryFormat.fromArchive(await this.packages.open(release));
    } catch {
      return;
    }
  }

  async read(
    digest: string,
    identity?: CategoryPackageIdentity,
    expectedSize?: number,
    progress?: (progress: CategoryPackageProgress) => void,
  ): Promise<Uint8Array> {
    if (!identity) return this.packages.read(digest);
    if (!CategoryFormatCatalog.isIdentity(identity) || identity.digest !== digest) throw Error("Invalid HXC pin");
    const { applied, releases } = this.cached();
    const revision = [...releases, ...applied].find((entry) => entry.categoryId === identity.categoryId && entry.digest === digest);
    CategoryDesktopVersion.assert(identity, revision?.minDesktopVersion);
    this.assertReadable(identity);
    try {
      return await this.packages.readVerified(identity);
    } catch (error) {
      if (error instanceof CategoryDesktopUpdateRequired) throw error;
      progress?.({ identity });
      const url = new URL(this.endpoint);
      url.pathname += `/${identity.categoryId}/${digest}`;
      const response = await this.request(url, {
        signal: AbortSignal.timeout(10000),
        redirect: "error",
        headers: desktopVersionHeaders,
      });
      const minimum = response.headers.get("X-HighTex-Min-Desktop-Version");
      if (response.status === 426 && CategoryDesktopVersion.isMinimum(minimum))
        throw new CategoryDesktopUpdateRequired(identity, minimum);
      if (!response.ok || response.headers.get("content-type") !== "application/x-hightex" || !response.body)
        throw Error(`Pinned HXC ${digest} could not be downloaded (HTTP ${response.status})`);

      const limit = expectedSize ?? maxArchiveBytes;
      const contentLength = Number(response.headers.get("content-length"));
      const total = expectedSize ??
        (Number.isSafeInteger(contentLength) && contentLength > 0 && contentLength <= limit
          ? contentLength : undefined);
      const bytes = new Uint8Array(limit);
      const reader = response.body.getReader();
      let length = 0;
      let lastPercent = -1;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          if (length + chunk.value.byteLength > limit) throw Error("HXC download exceeds its size limit");
          bytes.set(chunk.value, length);
          length += chunk.value.byteLength;
          if (progress && total) {
            const percent = Math.min(99, Math.floor(100 * length / total));
            if (percent !== lastPercent) {
              lastPercent = percent;
              progress({ identity, percent });
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
      if (expectedSize !== undefined && length !== expectedSize) throw Error("HXC download size differs from the catalog");
      progress?.({ identity, verifying: true });
      const archive = length === bytes.byteLength ? bytes : bytes.slice(0, length);
      this.assertReadable(identity);
      await this.packages.install(identity, archive);
      return archive;
    }
  }

  private assertReadable(identity: CategoryPackageIdentity) {
    const state = this.cached();
    if (!state.latestOnly || this.retained(identity.digest)) return;
    const hasReplacement = [...state.applied, ...state.releases].some((entry) =>
      entry.categoryId === identity.categoryId &&
      entry.digest !== identity.digest &&
      CategoryFormatCatalog.compare(entry, identity) >= 0,
    );
    if (hasReplacement) throw Error("HXC revision has been replaced");
  }

  private static isIdentity(value: unknown): value is CategoryPackageIdentity {
    if (!value || typeof value !== "object") return false;
    const { categoryId, resourceVersion, digest } = value as Partial<CategoryPackageIdentity>;
    return typeof categoryId === "number" && Number.isSafeInteger(categoryId) && categoryId > 0 &&
      typeof resourceVersion === "string" && resourceVersion.length <= 64 && Boolean(resourceVersion.trim()) &&
      typeof digest === "string" && /^[a-f0-9]{64}$/.test(digest);
  }

  static parseReleases(value: unknown): CategoryFormatRelease[] {
    if (!Array.isArray(value)) throw Error("Invalid HXC catalog");
    const ids = new Set<number>();
    return value.map((entry: unknown) => {
      if (!this.isIdentity(entry) || !("size" in entry) || typeof entry.size !== "number" ||
        !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > maxArchiveBytes ||
        ("minDesktopVersion" in entry && !CategoryDesktopVersion.isMinimum(entry.minDesktopVersion)) ||
        ids.has(entry.categoryId))
        throw Error("Invalid or duplicate HXC release");
      ids.add(entry.categoryId);
      return {
        categoryId: entry.categoryId,
        resourceVersion: entry.resourceVersion,
        digest: entry.digest,
        size: entry.size,
        ...("minDesktopVersion" in entry && CategoryDesktopVersion.isMinimum(entry.minDesktopVersion) &&
          { minDesktopVersion: entry.minDesktopVersion }),
        ...("publishedAt" in entry && typeof entry.publishedAt === "string" &&
          Number.isFinite(Date.parse(entry.publishedAt)) && { publishedAt: entry.publishedAt }),
      };
    });
  }

  private cached(): CategoryCatalogState {
    try {
      const data = this.cache.load();
      if (!data) return { releases: [], applied: [] };
      if (Array.isArray(data)) {
        // The old cache selected the advertised revision if its package existed.
        const current = CategoryFormatCatalog.parseReleases(data);
        return { releases: current, applied: current };
      }
      const { releases: entries, applied, latestOnly, layoutBaselines } = data as Partial<CategoryCatalogState>;
      if (!Array.isArray(applied) || !applied.every((entry) => CategoryFormatCatalog.isIdentity(entry)) ||
          new Set(applied.map(({ categoryId }) => categoryId)).size !== applied.length)
        throw Error("Invalid local HXC selection");
      return {
        releases: CategoryFormatCatalog.parseReleases(entries),
        applied,
        ...(typeof latestOnly === "boolean" && { latestOnly }),
        ...(layoutBaselines !== undefined && { layoutBaselines: CategoryFormatCatalog.parseLayoutBaselines(layoutBaselines) }),
      };
    } catch (error) {
      this.onRefreshError(error);
      return { releases: [], applied: [] };
    }
  }

  private async refresh(): Promise<void> {
    try {
      const response = await this.request(this.endpoint, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(4000),
        redirect: "error",
      });
      if (!response.ok) throw Error(`HXC catalog returned HTTP ${response.status}`);
      const payload = await response.json();
      const current = CategoryFormatCatalog.parseReleases(payload?.data);
      const state = this.cached();
      const layoutBaselines = payload?.layoutBaselines === undefined ? state.layoutBaselines :
        [...new Map(
          [...(state.layoutBaselines ?? []), ...CategoryFormatCatalog.parseLayoutBaselines(payload.layoutBaselines)]
            .map((entry) => [entry.digest, entry]),
        ).values()];
      const previousByCategory = new Map(state.releases.map((release) => [release.categoryId, release]));
      for (const release of current) {
        const previous = previousByCategory.get(release.categoryId);
        if (previous?.resourceVersion === release.resourceVersion && previous.digest !== release.digest)
          throw Error(`HXC catalog changed the digest of published format ${release.categoryId}@${release.resourceVersion}`);
      }
      const active = new Set(current.map(({ categoryId }) => categoryId));
      const latestOnly = payload?.updatePolicy === "latest";
      this.cache.save({
        releases: current,
        applied: latestOnly ? state.applied : state.applied.filter(({ categoryId }) => active.has(categoryId)),
        latestOnly,
        ...(layoutBaselines && { layoutBaselines }),
      });
      for (const release of current)
        if (previousByCategory.get(release.categoryId)?.digest !== release.digest)
          this.onChanged?.(release.categoryId);
      for (const id of previousByCategory.keys())
        if (!active.has(id)) this.onChanged?.(id);
    } catch (error) {
      this.onRefreshError(error);
      throw error;
    }
  }
}
