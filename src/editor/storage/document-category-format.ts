import { useIPC } from "@/hooks/use-ipc";
import type { HighTexDB } from "./hightex-db";
import { CategoryFormat } from "@/document-engine/category";
import { CategoryDesktopUpdateRequired, CategoryPackageUnavailable } from "@/exception/category-package-error";
import { EditorPDFStateError } from "@/exception/editor-pdf-state-error";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import type { HighTexManifest } from "@hightex/importer";

export class DocumentCategoryFormat {
  private static readonly bundled = new Map<string, Promise<CategoryFormat | undefined>>();

  static archiveIdentity(manifest: HighTexManifest): DocumentCategoryFormatIdentity | undefined {
    if (manifest.schema_version !== 3) return;
    const { category, categoryFormat } = manifest.document;
    return { categoryId: Number(category), ...categoryFormat, archiveSchemaVersion: 3 };
  }

  /** Keep local metadata when a same-category draft is replaced by a portable archive. */
  static pinnedIdentity(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    category = document.category,
  ): DocumentCategoryFormatIdentity | undefined {
    const pin = document.categoryFormat;
    return pin && String(pin.categoryId) === category ? pin : undefined;
  }

  /** Callers pass the same stored revision they are using for document content. */
  static async openPinnedArchive(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
  ) {
    const pin = this.pinnedIdentity(document);
    if (!pin) return undefined;
    try {
      const result = await useIPC("hightex").hightex.categoryPackage(pin.digest, pin);
      if ("minDesktopVersion" in result) throw new CategoryDesktopUpdateRequired(pin, result.minDesktopVersion);
      return await CategoryFormat.readArchive(result.bytes, pin, result.legacyLayout);
    } catch (cause) {
      if (cause instanceof CategoryDesktopUpdateRequired) throw cause;
      throw new CategoryPackageUnavailable(pin, cause);
    }
  }

  /** Shipped revisions are available before the first catalog refresh. */
  static readBundled(category: string) {
    let pending = this.bundled.get(category);
    if (!pending) {
      const api = useIPC("hightex").hightex;
      if (!api?.baselineCategoryFormat) return Promise.resolve(undefined);
      pending = api.baselineCategoryFormat(Number(category)).then(async (archive) => {
        if (!archive) return;
        if (String(archive.identity.categoryId) !== category)
          throw Error("Bundled HXC does not match the requested category");
        return CategoryFormat.read(archive.bytes, archive.identity, archive.legacyLayout);
      }).catch((error) => {
        this.bundled.delete(category);
        throw error;
      });
      this.bundled.set(category, pending);
    }
    return pending;
  }

  static async read(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    known?: CategoryFormat,
  ) {
    if (this.pinnedIdentity(document)) return this.readPinned(document, known);
    if (known && String(known.identity.categoryId) === document.category) return known;
    return this.readBundled(document.category);
  }

  /** Use an explicitly selected presentation for the live editor and its PDF. */
  static async readPinned(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    known?: CategoryFormat,
  ) {
    if (known && this.pinnedIdentity(document)?.digest === known.identity.digest)
      return known;
    const stored = await this.openPinnedArchive(document);
    return stored && CategoryFormat.fromArchive(stored);
  }

  static async readCustom(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    known?: CategoryFormat,
  ) {
    const format = await this.read(document, known);
    return format && !format.archive.legacyLayout ? format : undefined;
  }

  /** Resolve the catalog policy before installing an incoming or editable draft. */
  static async prepare(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    chapters: () => Iterable<string> | Promise<Iterable<string>>,
    verifyExisting = false,
  ): Promise<DocumentCategoryFormatIdentity | undefined> {
    return (await this.resolveIncoming(document, chapters, verifyExisting)).identity;
  }

  /** Reuse the package checked for compatibility when rendering an immutable archive. */
  static async resolveIncoming(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    chapters: () => Iterable<string> | Promise<Iterable<string>>,
    verifyExisting = false,
  ): Promise<{ identity?: DocumentCategoryFormatIdentity; format?: CategoryFormat }> {
    const previous = this.pinnedIdentity(document);
    const categoryId = Number(document.category);
    if (!Number.isSafeInteger(categoryId) || categoryId < 1) return { identity: previous };
    const api = typeof window !== "undefined" ? useIPC("hightex").hightex : undefined;
    const result = await api?.latestCategoryFormat?.(categoryId, previous);
    if (result?.status === "blocked")
      throw CategoryPackageUnavailable.fromResolution(result);
    const identity = result?.status === "ready" ? result.identity : previous;
    let format: CategoryFormat | undefined;
    if (identity && (verifyExisting || identity.digest !== previous?.digest)) {
      format = await this.readPinned({ ...document, categoryFormat: identity });
      const editable = new Set(format?.navigation.map(({ id }) => id));
      // Frozen legacy stores can contain placeholder rows for generated front matter.
      for (const chapter of await chapters())
        if (!editable.has(chapter))
          throw new CategoryPackageUnavailable(identity, undefined, "conflict");
    }
    if (identity && (result?.status === "ready" || previous?.archiveSchemaVersion === 3))
      return { identity: { ...identity, archiveSchemaVersion: 3 }, format };
    return { identity, format };
  }

  static async prepareStored(documentId: string, db: HighTexDB, sessionFormat?: CategoryPackageIdentity) {
    const document = await db.documents.get(documentId);
    if (!document || !useIPC("hightex").hightex?.latestCategoryFormat) return;
    if (sessionFormat && this.pinnedIdentity(document)?.digest === sessionFormat.digest) return;
    const prefix = `${documentId}.`;
    const authoredIds = async () => new Set(
      (await db.chapters.where("id").startsWith(prefix).toArray())
        .filter(({ id, content }) => !id.slice(prefix.length).includes(".") && content.length > 0)
        .map(({ id }) => id.slice(prefix.length)),
    );
    let validated = new Set<string>();
    const previous = this.pinnedIdentity(document);
    const identity = await this.prepare(document, async () => validated = await authoredIds());
    if (!identity || (identity.digest === previous?.digest &&
      identity.archiveSchemaVersion === previous.archiveSchemaVersion)) return;
    return db.transaction("rw", db.documents, db.chapters, async () => {
      const latest = await db.documents.get(documentId);
      const current = latest && this.pinnedIdentity(latest);
      if (latest?.category === document.category && current?.digest === identity.digest &&
        current.archiveSchemaVersion === identity.archiveSchemaVersion) return identity;
      if (latest?.category !== document.category || current?.digest !== previous?.digest)
        throw Error("Document category changed while preparing the format");
      if (previous?.digest !== identity.digest)
        for (const id of await authoredIds())
          if (!validated.has(id)) throw Error("Document structure changed while preparing the format");
      await db.documents.update(documentId, { categoryFormat: identity });
      return identity;
    });
  }

  static async assertExportRevision(
    document: Pick<HighTexDocument, "category" | "categoryFormat">,
    formatDigest: string | undefined,
    signal: AbortSignal,
  ) {
    const api = useIPC("hightex").hightex;
    if (!api?.latestCategoryFormat) return;
    const active = this.pinnedIdentity(document);
    if (active?.archiveSchemaVersion === 3 && active.digest === formatDigest) {
      await this.openPinnedArchive(document);
      signal.throwIfAborted();
      return;
    }
    const result = await api.latestCategoryFormat(Number(document.category), active);
    signal.throwIfAborted();
    if (result.status === "blocked")
      throw new EditorPDFStateError(CategoryPackageUnavailable.fromResolution(result).description);
    if (result.status === "ready" && result.identity && result.identity.digest !== formatDigest)
      throw new EditorPDFStateError(t("category_page.export_update_required", { version: result.identity.resourceVersion }));
  }

  static async prepareForArchiveExport(documentId: string, db: HighTexDB) {
    const api = useIPC("hightex").hightex;
    if (!api?.latestCategoryFormat) return;
    if (!await useIPC("editor").editor?.has?.(documentId)) {
      await this.prepareStored(documentId, db);
      return;
    }
    const document = await db.documents.get(documentId);
    if (!document) return;
    const previous = this.pinnedIdentity(document);
    if (previous?.archiveSchemaVersion === 3) {
      await this.openPinnedArchive(document);
      return;
    }
    const result = await api.latestCategoryFormat(Number(document.category), previous);
    if (result.status === "blocked")
      throw CategoryPackageUnavailable.fromResolution(result);
    if (result.status === "ready" && result.identity && result.identity.digest !== previous?.digest)
      throw new ShouldNotified(t("category_page.export_update_required", { version: result.identity.resourceVersion }));
  }

  /** Attach a verified package once. Installing a newer release never changes an existing pin. */
  static async pin(
    documentId: string,
    identity: CategoryPackageIdentity,
    db: HighTexDB,
    validate?: (pkg: CategoryPackage, document: HighTexDocument) => void,
  ): Promise<void> {
    const pin = { ...identity };
    const category = String(pin.categoryId);
    const pkg = await this.openPinnedArchive({ category, categoryFormat: pin });
    if (!pkg) throw Error("The HXC package does not match the requested category");
    await db.transaction("rw", db.documents, async () => {
      const document = await db.documents.get(documentId);
      if (document?.category !== category)
        throw Error("The document category changed before its format was pinned");
      const current = this.pinnedIdentity(document);
      if (
        current &&
        (current.digest !== pin.digest || current.resourceVersion !== pin.resourceVersion)
      )
        throw Error("The document already has a different pinned category format");
      if (!current) {
        validate?.(pkg, document);
        await db.documents.update(documentId, { categoryFormat: pin });
      }
    });
  }
}
