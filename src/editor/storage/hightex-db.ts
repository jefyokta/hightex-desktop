import { sha256Bytes, sha256Text } from "@/utils/sha256";
import { contentAssets } from "@/utils/content-assets";
import { t } from "@/utils/lang";
import { editorWindows } from "@/workspaces/editor/windows";
import { CloudError } from "@/exception/cloud-error";
import { defaulBib } from "@/data/default-bib";
import Dexie, { Table } from "dexie";
import { editorNotifications } from "@/editor/notifications";
import { CiteUtils } from "bibtex.js";
import { Symbols } from "@/utils/symbol";
import { ActionCanceled } from "@/exception/action-canceled";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { sortAliases } from "@/utils/sort-aliases";
import { aliasKey } from "@/utils/alias-key";
import {
  getProfileVariables,
  isProfileVariable,
  getWorkspaceAuthorProfile,
  resolveAuthorProfile,
} from "@/utils/document-profile";
import {
  withCloudAcademicSource,
  preserveCloudAcademic,
} from "@/utils/cloud-academic";
import { migrateDocumentCommittee } from "@/utils/document-committee";
import { DocumentCategoryFormat } from "./document-category-format";
import { previewDocumentDraft } from "../document-drafts";

export function abortPendingWrite(signal: AbortSignal) {
  signal.throwIfAborted();
  const transaction = Dexie.currentTransaction;
  if (!transaction) throw Error("Missing write transaction");
  const abort = () => transaction.abort();
  const release = () => signal.removeEventListener("abort", abort);
  signal.addEventListener("abort", abort, { once: true });
  transaction.on("complete", release);
  transaction.on("abort", release);
}

export class HighTexDB extends Dexie {
  documents!: Table<HighTexDocument, string>;
  chapters!: Table<HighTexChapter, string>;
  cite!: Table<CiteRecord, string>;
  chapterGraphs!: Table<ChapterGraph, string>;
  images!: Table<ImageRecord, string>;
  documentVariables!: Table<Variable, [string, string]>;
  aliases!: Table<Alias, string>;

  private static instance?: HighTexDB;
  private documentIdentityOnly = false;

  constructor(
    name = "HighTexDB",
    private readonly workspaceIdentity = true,
  ) {
    super(name);

    this.version(1).stores({
      documents: "id",
      chapters: "id",
      cite: "key, documentId",
      chapterGraphs: "id",
      images: "id, documentId",
      variables: "name, documentId",
      // Alias keys include the document ID to keep identical abbreviations separate.
      aliases: "key, documentId",
      file: "filePath, documentId",
    });
    // Keep the original table for recovery. Its name-only key cannot distinguish documents.
    this.version(2)
      .stores({
        documentVariables: "[documentId+name], documentId, name",
      })
      .upgrade(async (transaction) => {
        const variables = await transaction.table("variables").toArray();
        await transaction.table("documentVariables").bulkPut(variables);
      });
    this.version(3)
      .stores({})
      .upgrade(async (transaction) => {
        await transaction
          .table<HighTexDocument>("documents")
          .toCollection()
          .modify((document) => {
            const migrated = migrateDocumentCommittee(document);
            document.config = migrated.config;
            document.profile = migrated.profile;
          });
      });
    this.version(4)
      .stores({ documents: "id, parentId" })
      .upgrade(async (transaction) => {
        await transaction
          .table<HighTexDocument>("documents")
          .toCollection()
          .modify((document) => {
            document.parentId ??= null;
          });
      });
    this.on("populate", (transaction) => {
      return transaction.table("cite").bulkPut(defaulBib);
    });
  }
  async warm() {
    await this.cite.bulkPut(defaulBib);
  }

  /** Only a dedicated read-only renderer may temporarily bind a private store. */
  bindPreview() {
    if (this.workspaceIdentity) throw Error("Expected a private preview store");
    const previous = HighTexDB.instance;
    HighTexDB.instance = this;
    return () => {
      if (HighTexDB.instance === this) HighTexDB.instance = previous;
    };
  }

  /** A cloud review or profile-less preview resolves variables from the document. */
  bindDocumentIdentity() {
    this.documentIdentityOnly = true;
  }

  private async resolveProfile(document: HighTexDocument) {
    return resolveAuthorProfile(
      document,
      this.workspaceIdentity && !this.documentIdentityOnly
        ? await getWorkspaceAuthorProfile()
        : undefined,
    );
  }

  static getInstance() {
    if (!this.instance) {
      this.instance = new HighTexDB();
    }
    return this.instance;
  }

  static async getDocuments() {
    return await this.getInstance().documents.toArray();
  }
  static async getMainDocuments() {
    return (await this.getDocuments()).filter((document) => !document.parentId);
  }
  deleteVar(name: string, docId: string) {
    return this.documentVariables
      .where("name")
      .equals(name)
      .and((v) => v.documentId == docId)
      .delete();
  }

  private async writeDocument(document: HighTexDocument) {
    const current = await this.documents.get(document.id);
    const profile = current ? current.profile : document.profile;
    const categoryFormat =
      current &&
      DocumentCategoryFormat.pinnedIdentity(current, document.category);
    const next = migrateDocumentCommittee(
      preserveCloudAcademic(current, {
        ...document,
        // A save or reconnect may have changed the file path since the settings panel opened.
        file: current ? current.file : document.file,
        categoryFormat,
        // Author identity is always resolved from the active workspace.
        profile,
        authorProfileMode: "workspace",
        updatedAt: new Date(),
      }),
    );
    await this.documents.put(next);
    return next;
  }

  private dispatchDocumentUpdate(document: HighTexDocument) {
    editorNotifications.dispatch("document:updated", { document });
    return document;
  }

  async updateDocument(document: HighTexDocument) {
    const updated = await this.transaction("rw", this.documents, () =>
      this.writeDocument(document),
    );
    return this.dispatchDocumentUpdate(updated);
  }

  async updateDocumentDraft(
    draft: HighTexDocument,
    original?: HighTexDocument,
    options: {
      keywords?: boolean;
      checkCurrent?: (current: HighTexDocument) => Promise<void>;
    } = {},
  ) {
    const updated = await this.transaction("rw", this.documents, async () => {
      const current = await this.documents.get(draft.id);
      if (!current) throw new Error("Document unavailable");
      await options.checkCurrent?.(current);
      const merged = previewDocumentDraft(current, draft, original, options);
      return this.writeDocument(merged);
    });
    return this.dispatchDocumentUpdate(updated);
  }

  async cacheCloudAcademic(documentId: string, data: CloudAcademicData) {
    if (!data.serverDocumentId) throw new CloudError("cloud_changed");
    const updated = await this.transaction("rw", this.documents, async () => {
      const document = await this.documents.get(documentId);
      if (!document) throw new Error("Document not found");
      const source = document.cloudAcademic;
      if (
        source &&
        (source.accountId !== data.session.accountId ||
          source.serverUrl !== data.session.serverUrl ||
          source.serverDocumentId !== data.serverDocumentId)
      )
        throw new CloudError("academic_scope");
      const next = withCloudAcademicSource(document, data);
      await this.documents.put(next);
      return next;
    });
    editorNotifications.dispatch("document:updated", { document: updated });
    return updated;
  }

  async documentDeletionIds(documentId: string) {
    const descendants: string[] = [];
    const collect = async (parentId: string) => {
      const children = await this.documents
        .where("parentId")
        .equals(parentId)
        .primaryKeys();
      for (const childId of children) {
        await collect(childId);
        descendants.push(childId);
      }
    };
    await collect(documentId);
    return [...descendants, documentId];
  }

  async deleteDocument(documentId: string, confirmedIds?: readonly string[]) {
    const ids = confirmedIds ? [...confirmedIds] : await this.documentDeletionIds(documentId);

    if (editorWindows.available) {
      for (const id of ids) {
        if (await editorWindows.isOpen(id)) {
          throw new ShouldNotified({
            message: "Cannot delete document while it is being edited",
            description: t("dashboard.delete_open"),
          });
        }
      }
    }

    const chapters = await Promise.all(
      ids.map((id) => this.chapters.where("id").startsWith(`${id}.`).toArray()),
    );
    const chapterIds = chapters.flatMap((items) => items.map(({ id }) => id));
    await this.transaction(
      "rw",
      [
        this.documents,
        this.chapters,
        this.chapterGraphs,
        this.images,
        this.documentVariables,
        this.aliases,
      ],
      async () => {
        // A version may have been created or moved while the dialog was open.
        if (confirmedIds) {
          const current = await this.documentDeletionIds(documentId);
          if (current.length !== ids.length || current.some((id, i) => id !== ids[i]))
            throw new ShouldNotified(t("dashboard.delete_changed"));
        }
        await this.documents.bulkDelete(ids);
        await this.chapters.bulkDelete(chapterIds);
        await this.deleteChapterGraphs(chapterIds);
        const shared = contentAssets(await this.chapters.toArray()).images;
        await this.images.where("documentId").anyOf(ids)
          .filter(image => shared.has(image.id)).modify({ documentId: "__shared_assets__" });
        await Promise.all(
          ids.flatMap((id) => [
            this.images.where("documentId").equals(id).delete(),
            this.documentVariables.where("documentId").equals(id).delete(),
            this.aliases.where("documentId").equals(id).delete(),
          ]),
        );
      },
    );
    return true;
  }

  async saveImage(
    blob: Blob, documentId: string, source?: DiagramSource, missingVisual = false,
  ): Promise<string> {
    const visual = missingVisual ? null : await sha256Bytes(new Uint8Array(await blob.arrayBuffer()));
    const id = await sha256Text(JSON.stringify([documentId, visual, source?.format, source?.content]));
    await this.transaction("rw", this.images, async () => {
      if (await this.images.get(id)) return;
      await this.images.add({
        id, blob, documentId, createdAt: Date.now(),
        ...(source && { source }),
        ...(missingVisual && { missingVisual }),
      });
    });
    return id;
  }

  async getBlob(id: string): Promise<Blob | null> {
    const record = await this.images.get(id);
    return record?.missingVisual ? null : record?.blob ?? null;
  }

  private async deleteChapterGraphs(chapterIds: string[]) {
    const graphs = await this.chapterGraphs.bulkGet(chapterIds);

    const validGraphs = graphs.filter((g) => g !== undefined);

    await Promise.all(validGraphs.map((g) => this.chapterGraphs.delete(g.id)));
  }

  async getCites() {
    return (await this.cite.toArray()).map((c) => {
      return new CiteUtils(c.bib).setId(c.key);
    });
  }

  async getVars(documentId: string) {
    const [global, local] = await Promise.all([
      this.getGlobalVars(),
      this.getVarsOnlyOn(documentId),
    ]);
    return Array.from(
      new Map(
        [...global, ...local].map((variable) => [variable.name, variable]),
      ).values(),
    );
  }
  async getVarsOnlyOn(documentId: string) {
    const [variables, document] = await Promise.all([
      this.documentVariables.where("documentId").equals(documentId).toArray(),
      this.documents.get(documentId),
    ]);
    const profile = document
      ? await this.resolveProfile(document)
      : undefined;
    return [
      ...variables.filter(
        (variable) =>
          !isProfileVariable(variable.name) &&
          !["title", "altTitle"].includes(variable.name),
      ),
      ...(document
        ? ["title", "altTitle"].map((name) => ({
            documentId,
            name,
            value: document[name as "title" | "altTitle"],
          }))
        : []),
      ...Object.entries(getProfileVariables(profile)).map(([name, value]) => ({
        documentId,
        name,
        value,
      })),
    ];
  }

  async getVar(name: string, documentId = "global") {
    if (name === "title" || name === "altTitle") {
      const document = await this.documents.get(documentId);
      if (document) return document[name];
    }
    if (isProfileVariable(name)) {
      const document = await this.documents.get(documentId);
      const profile = document
        ? await this.resolveProfile(document)
        : undefined;
      const values = getProfileVariables(profile);
      return name === "cv"
        ? (profile?.cv ?? "")
        : (values[name as keyof typeof values] ?? "");
    }
    const local = await this.documentVariables.get([documentId, name]);
    const global =
      local ?? (await this.documentVariables.get(["global", name]));
    return global?.value;
  }

  async getGlobalVars() {
    return this.documentVariables
      .where("documentId")
      .equals("global")
      .filter((variable) => !isProfileVariable(variable.name))
      .toArray();
  }
  async setVar(
    name: string,
    value: string,
    documentId = "global",
  ): Promise<void> {
    if (Symbols.find((s) => s[0] === name)) {
      throw new ActionCanceled(
        `cannot create var with name '${name}', because its belongs to a symbol`,
      );
    }
    await this.documentVariables.put({
      name,
      value,
      documentId,
    });
  }

  async getAliases(documentId: string) {
    return sortAliases(
      (await this.aliases.where("documentId").equals(documentId).toArray()).map(
        (e) => {
          return {
            key: aliasKey(e.key, e.documentId),
            value: e.value,
          };
        },
      ),
    );
  }

  async setAlias(key: string, value: string, documentId: string) {
    await this.aliases.put({ key: `${documentId}.${key}`, value, documentId });
  }
}
