import { importedCitationKey, isManualCitation } from "../citation-keys";
import { restoreConfigDates } from "../thesis-dates";
import { assertSupportedContent, numberedListNode } from "../document-content";
import { archiveChapterId, authoredChapterIds } from "./content-policy";
import { CloudError } from "@/exception/cloud-error";
import type { ImportedHighTex } from "@hightex/importer";
import type { LocalDocumentArchive } from "./exporter";
import { readImportModel } from "./import-model";
import { aliasKey } from "../alias-key";
import type { JSONContent } from "@tiptap/core";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { isProfileVariable } from "@/utils/document-profile";
import { contentAssets } from "@/utils/content-assets";
import { toWebPBlob } from "@/utils/images-to-webp";
import Dexie from "dexie";
import { migrateDocumentCommittee } from "@/utils/document-committee";
import { ReferenceRepository } from "@/editor/storage/reference-repository";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";

export interface DraftState {
  document?: HighTexDocument;
  chapters: HighTexChapter[];
  images: ImageRecord[];
  variables: Variable[];
  aliases: Alias[];
  graphs: ChapterGraph[];
}
export interface PreparedDraft {
  state: DraftState & { document: HighTexDocument };
  references: CiteRecord[];
}

export const draftTables = (db: HighTexDB) => [
  db.documents,
  db.chapters,
  db.images,
  db.documentVariables,
  db.aliases,
  db.chapterGraphs,
  db.cite,
];
export const captureDraft = async (
  db: HighTexDB,
  id: string,
): Promise<DraftState> =>
  db.transaction("r", draftTables(db), async () => ({
    document: await db.documents.get(id),
    chapters: await db.chapters.where("id").startsWith(`${id}.`).toArray(),
    images: await db.images.where("documentId").equals(id).toArray(),
    variables: await db.documentVariables
      .where("documentId")
      .equals(id)
      .toArray(),
    aliases: await db.aliases.where("documentId").equals(id).toArray(),
    graphs: await db.chapterGraphs.where("id").startsWith(`${id}.`).toArray(),
  }));

// Also compare content/assets, since not every legacy write updates updatedAt.
export const draftRevision = async (state: DraftState) => {
  const blobs = new Set<Blob>();
  const collect = (value: unknown) => {
    if (value instanceof Blob) blobs.add(value);
    else if (value && typeof value === "object")
      Object.values(value).forEach(collect);
  };
  collect(state);
  const hashes = new Map(
    await Promise.all(
      [...blobs].map(async (blob) => {
        const digest = await crypto.subtle.digest(
          "SHA-256",
          await blob.arrayBuffer(),
        );
        return [
          blob,
          Array.from(new Uint8Array(digest), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join(""),
        ] as const;
      }),
    ),
  );
  return JSON.stringify(state, (_key, value) =>
    value instanceof Blob
      ? {
          blobSize: value.size,
          blobType: value.type,
          sha256: hashes.get(value),
        }
      : value,
  );
};

/** Validate everything before opening a write transaction. Never warms an editor. */
export const prepareDraftImport = async (
  input: ImportedHighTex | LocalDocumentArchive,
  id: string,
  categories: Category[],
  prefix: string,
  options: { previousDocument?: HighTexDocument; deferCategoryResolution?: boolean } = {},
): Promise<PreparedDraft> => {
  const local = "buffer" in input ? input : undefined;
  const model = "buffer" in input ? readImportModel(input.buffer) : input;
  const categoryId = model.document.category;
  if (!categoryId) throw new CloudError("unknown_category");
  for (const chapter of model.chapters) assertSupportedContent(chapter.content);
  const archived = DocumentCategoryFormat.archiveIdentity(model.manifest);
  const previous = options.previousDocument && DocumentCategoryFormat.pinnedIdentity(options.previousDocument, categoryId);
  const recorded = archived ?? previous;
  const categoryFormat = options.deferCategoryResolution
    ? recorded
    : await DocumentCategoryFormat.prepare(
      { category: categoryId, categoryFormat: recorded },
      () => authoredChapterIds(model.chapters),
      Boolean(archived),
    );
  if (!options.deferCategoryResolution && !archived && previous &&
    previous.digest === categoryFormat?.digest)
      await DocumentCategoryFormat.readPinned({ category: categoryId, categoryFormat });
  if (!categoryFormat && !categories.some(({ id }) => String(id) === categoryId))
    throw new CloudError("unknown_category");
  const images: ImageRecord[] = [];
  // The portable format labels every visual as WebP, including older local PNG/SVG blobs.
  const originals = new Map(local?.images.map(image => [image.id, image]));
  const imageKeys = new Map<string, string>();
  const blobs = new Map<Blob, string>();
  const addImage = (key: string, blob: Blob, source?: DiagramSource, missingVisual = false, createdAt = 0) => {
    const existing = blobs.get(blob);
    const imageId = existing ?? `${prefix}image${images.length}`;
    imageKeys.set(key, imageId);
    if (!existing) {
      blobs.set(blob, imageId);
      images.push({
        id: imageId,
        ...(source && { source }),
        ...(missingVisual && { missingVisual }),
        blob,
        documentId: id,
        createdAt,
      });
    }
  };
  for (const [key, asset] of Object.entries(model.images)) {
    const original = originals.get(key);
    const blob = original?.blob ?? new Blob([new Uint8Array(asset.bytes)], { type: asset.mime });
    addImage(key, blob, model.sources?.[key], false, original?.createdAt);
    imageKeys.set(`files/assets/images/${key}.webp`, imageKeys.get(key)!);
  }
  for (const [key, source] of Object.entries(model.sources ?? {})) {
    if (imageKeys.has(key)) continue;
    addImage(key, new Blob([], { type: "image/webp" }), source, true, originals.get(key)?.createdAt);
    imageKeys.set(`files/assets/images/${key}.webp`, imageKeys.get(key)!);
  }
  const inlineImages = async (node: JSONContent): Promise<void> => {
    if (
      node.type === "image" &&
      typeof node.attrs?.src === "string" &&
      node.attrs.src.startsWith("data:")
    ) {
      const source = node.attrs.src;
      if (!imageKeys.has(source)) {
        const match =
          /^data:(image\/(?:webp|png|jpeg));base64,([a-zA-Z0-9+/=\s]+)$/.exec(
            source,
          );
        if (!match) throw new CloudError("invalid_archive");
        const inline = new Blob(
          [Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0))],
          { type: match[1] },
        );
        addImage(source, inline.type === "image/webp" ? inline : await toWebPBlob(inline));
      }
    }
    for (const child of node.content ?? []) await inlineImages(child);
  };
  for (const chapter of model.chapters)
    for (const node of chapter.content) await inlineImages(node);
  const referenceKeys = new Map(
    Object.keys(model.references).map((key, index) => [
      key,
      `${prefix}cite${index}`,
    ]),
  );
  const rewrite = (node: JSONContent): JSONContent => {
    node = numberedListNode(node);
    const attrs = node.attrs ? { ...node.attrs } : undefined;
    if (node.type === "image" && attrs && typeof attrs.src === "string") {
      if (/^https?:/i.test(attrs.src) && !imageKeys.has(attrs.src))
        throw new CloudError("external_asset");
      attrs.src = imageKeys.get(attrs.src) ?? `${prefix}missing_image`;
    }
    if (node.type === "cite" && attrs && !isManualCitation(attrs.manual) && typeof attrs.cite === "string")
      attrs.cite = attrs.cite
        .split("|")
        .filter(Boolean)
        .map((key) => importedCitationKey(key, referenceKeys, prefix))
        .join("|");
    return {
      ...node,
      ...(attrs ? { attrs } : {}),
      ...(node.content ? { content: node.content.map(rewrite) } : {}),
    };
  };
  const config = structuredClone(model.config) as HighTexDocument["config"];
  restoreConfigDates(config);
  const profile = model.profile
    ? {
        ...model.profile,
        ...(model.profilePicture
          ? {
              picture: local?.document.profile?.picture ?? new Blob([new Uint8Array(model.profilePicture.bytes)], {
                type: model.profilePicture.mime,
              }),
            }
          : {}),
      }
    : undefined;
  const state: PreparedDraft["state"] = {
    document: migrateDocumentCommittee({
      ...structuredClone(model.document),
      profile,
      id,
      parentId: null,
      branchName: undefined,
      parentRevision: undefined,
      category: categoryId,
      ...(categoryFormat && { categoryFormat }),
      config,
      updatedAt: new Date(),
    }),
    chapters: model.chapters.map((chapter) => ({
      id: `${id}.${archiveChapterId(chapter.id)}`,
      content: chapter.content.map(rewrite),
    })),
    images,
    variables: model.variables
      .filter((variable) => !isProfileVariable(variable.name))
      .map((variable) => ({ ...variable, documentId: id })),
    aliases: model.aliases.map((alias) => ({
      key: `${id}.${aliasKey(alias.key, model.document.id)}`,
      value: alias.value,
      documentId: id,
    })),
    graphs: [],
  };
  // The importer defaults an absent English title to "". Preserve absence on local copies.
  if (local) {
    if ("altTitle" in local.document) state.document.altTitle = local.document.altTitle;
    else Reflect.deleteProperty(state.document, "altTitle");
  }
  if (
    new Set(state.chapters.map((chapter) => chapter.id)).size !==
    state.chapters.length
  )
    throw new CloudError("invalid_archive");
  return {
    state,
    references: [...referenceKeys].map(([key, mapped]) => ({
      key: mapped,
      bib: model.references[key],
    })),
  };
};

const replace = async (db: HighTexDB, id: string, state: DraftState) => {
  const otherChapters = await db.chapters
    .filter((chapter) => !chapter.id.startsWith(`${id}.`))
    .toArray();
  const shared = contentAssets(otherChapters).images;
  // Older drafts can share global image IDs; preserve those bytes for consumers.
  await db.images
    .where("documentId")
    .equals(id)
    .filter((image) => shared.has(image.id))
    .modify({ documentId: "__shared_assets__" });
  await db.chapters.where("id").startsWith(`${id}.`).delete();
  await db.chapterGraphs.where("id").startsWith(`${id}.`).delete();
  await db.images.where("documentId").equals(id).delete();
  await db.documentVariables.where("documentId").equals(id).delete();
  await db.aliases.where("documentId").equals(id).delete();
  if (state.document) await db.documents.put(state.document);
  else await db.documents.delete(id);
  await db.chapters.bulkPut(state.chapters);
  await db.chapterGraphs.bulkPut(state.graphs);
  await db.images.bulkPut(state.images);
  await db.documentVariables.bulkPut(state.variables);
  await db.aliases.bulkPut(state.aliases);
};

export const installDraft = async (
  db: HighTexDB,
  prepared: PreparedDraft,
  before: DraftState,
  verify?: () => Promise<void>,
) => {
  const id = prepared.state.document.id;
  if (before.document) {
    prepared.state.document.parentId = before.document.parentId ?? null;
    prepared.state.document.branchName = before.document.branchName;
    if (before.document.agentWorkspace) prepared.state.document.agentWorkspace = true;
    prepared.state.document.parentRevision = before.document.parentRevision;
    prepared.state.document.categoryFormat ??= DocumentCategoryFormat.pinnedIdentity(
      before.document,
      prepared.state.document.category,
    );
  }
  const expected = await draftRevision(before);
  await db.transaction("rw", draftTables(db), async () => {
    if (
      (await Dexie.waitFor(draftRevision(await captureDraft(db, id)))) !==
      expected
    )
      throw new CloudError("local_changed");
    await verify?.();
    const references = await new ReferenceRepository(db).importDocument(prepared.references, id);
    const rewrite = (node: JSONContent): JSONContent => ({
      ...node,
      ...(node.type === "cite" && !isManualCitation(node.attrs?.manual) && typeof node.attrs?.cite === "string"
        ? {
            attrs: {
              ...node.attrs,
              cite: [...new Set(node.attrs.cite
                .split("|")
                .map((key) => references.keys.get(key) ?? key))].join("|"),
            },
          }
        : {}),
      ...(node.content ? { content: node.content.map(rewrite) } : {}),
    });
    prepared.state.chapters = prepared.state.chapters.map((chapter) => ({
      ...chapter,
      content: chapter.content.map(rewrite),
    }));
    prepared.references = references.records;
    await replace(db, id, prepared.state);
  });
};

/** If acceptance fails, restore only while no newer local edits have occurred. */
export const rollbackDraft = async (
  db: HighTexDB,
  prepared: PreparedDraft,
  before: DraftState,
) => {
  const id = prepared.state.document.id;
  const expected = await draftRevision(prepared.state);
  await db.transaction("rw", draftTables(db), async () => {
    if (
      (await Dexie.waitFor(draftRevision(await captureDraft(db, id)))) !==
      expected
    )
      throw new CloudError("local_changed");
    await replace(db, id, before);
  });
};
