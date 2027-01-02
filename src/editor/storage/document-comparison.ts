import type { JSONContent } from "@tiptap/core";
import type { DocumentAsset, DocumentRenderModel } from "@/types/document-snapshot";
import { readDocumentSnapshot } from "./document-snapshot";
import { documentRenderFingerprint, documentRenderModel } from "../document/render-model";
import { aliasKey } from "@/utils/alias-key";
import { textOf } from "@/utils/text-of";
import { HighTexDB } from "./hightex-db";
import Dexie from "dexie";

export type CompareStatus = "added" | "removed" | "modified";

export type DocumentCompareEntry = {
  key: string;
  status: CompareStatus;
  before?: string;
  after?: string;
  beforeText?: string;
  afterText?: string;
  textUnchanged?: boolean;
  beforeNodes?: JSONContent[];
  afterNodes?: JSONContent[];
  /** Borrow the immutable source assets for on-demand comparison previews. */
  assets?: { main?: DocumentAsset; branch?: DocumentAsset };
};

export type DocumentCompareSection = {
  key: string;
  entries: DocumentCompareEntry[];
};

export type DocumentComparison = {
  review?: BranchReview;
  main: HighTexDocument;
  branch: HighTexDocument;
  sections: DocumentCompareSection[];
  summary: Record<CompareStatus, number>;
  sources: { main: DocumentRenderModel; branch: DocumentRenderModel };
};

export type BranchReview = {
  id: string;
  mainId: string;
  parentRevision?: string;
  main: string;
  branch: string;
};

export async function comparisonSource(id: string) {
  const snapshot = await readDocumentSnapshot(id);
  const model = await Dexie.waitFor(documentRenderModel(snapshot));
  const fingerprint = await Dexie.waitFor(documentRenderFingerprint(model));
  return { data: snapshot.document, model, revision: JSON.stringify([fingerprint, snapshot.document.categoryFormat?.digest]) };
}

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
};

const serialized = (value: unknown) => JSON.stringify(canonical(value));
const display = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(canonical(value), null, 2);

const flatten = (
  value: unknown,
  prefix = "",
  result = new Map<string, unknown>(),
) => {
  if (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length
  ) {
    for (const [key, child] of Object.entries(value))
      flatten(child, prefix ? `${prefix}.${key}` : key, result);
  } else if (prefix) result.set(prefix, value);
  return result;
};

const compareMaps = (
  main: Map<string, unknown>,
  branch: Map<string, unknown>,
): DocumentCompareEntry[] =>
  [...new Set([...main.keys(), ...branch.keys()])]
    .sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
    .flatMap((key) => {
      const hasMain = main.has(key);
      const hasBranch = branch.has(key);
      const before = main.get(key);
      const after = branch.get(key);
      if (hasMain && hasBranch && serialized(before) === serialized(after))
        return [];
      return [
        {
          key,
          status: !hasMain
            ? ("added" as const)
            : !hasBranch
              ? ("removed" as const)
              : ("modified" as const),
          before: hasMain ? display(before) : undefined,
          after: hasBranch ? display(after) : undefined,
        },
      ];
    });

const digest = async (bytes: Uint8Array) => {
  const input = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(input).set(bytes);
  const result = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(result), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
};

const bibIdentity = (key: string, bib: string) => {
  const match = bib.match(/@\s*[\w-]+\s*\{\s*([^,\s]+)\s*,/);
  return match?.[1]?.trim() || key;
};

const normalizeBib = (bib: string) =>
  bib
    .replace(/@\s*([\w-]+)\s*\{\s*([^,\s]+)\s*,/, "@$1{<key>,")
    .replace(/\s+/g, " ")
    .trim();

const aliasMap = (model: DocumentRenderModel) => {
  return new Map(
    model.aliases.map(({ key, value }) => [
      aliasKey(key, model.document.id),
      value,
    ]),
  );
};

const referenceMaps = (model: DocumentRenderModel) => {
  const keyToIdentity = new Map<string, string>();
  const records = new Map<string, unknown>();
  for (const [key, bib] of Object.entries(model.references)) {
    const identity = bibIdentity(key, bib);
    keyToIdentity.set(key, identity);
    records.set(identity, normalizeBib(bib));
  }
  return { keyToIdentity, records };
};

const normalizeNode = (
  node: JSONContent,
  images: Map<string, string>,
  references: Map<string, string>,
): JSONContent => {
  const attrs = node.attrs ? { ...node.attrs } : undefined;
  if (attrs && node.type === "image" && typeof attrs.src === "string")
    attrs.src = images.get(attrs.src) ?? attrs.src;
  if (attrs && node.type === "cite" && typeof attrs.cite === "string")
    attrs.cite = attrs.cite
      .split("|")
      .map((key) => references.get(key) ?? key)
      .join("|");
  return {
    ...node,
    ...(attrs ? { attrs } : {}),
    ...(node.content
      ? {
          content: node.content.map((child) =>
            normalizeNode(child, images, references),
          ),
        }
      : {}),
  };
};

const imageIdentities = async (model: DocumentRenderModel) => {
  const identities = new Map<string, string>();
  const records = new Map<string, unknown>();
  const assets = new Map<string, DocumentAsset>();
  for (const [id, image] of Object.entries(model.images)) {
    const visual = await digest(image.bytes);
    const source = model.sources?.[id];
    const hash = source ? await digest(new TextEncoder().encode(JSON.stringify([visual, source.format, source.content]))) : visual;
    identities.set(id, hash);
    assets.set(hash, image);
    records.set(hash, { mime: image.mime, bytes: image.bytes.byteLength });
  }
  for (const [id, source] of Object.entries(model.sources ?? {})) {
    if (identities.has(id)) continue;
    const hash = await digest(new TextEncoder().encode(JSON.stringify([null, source.format, source.content])));
    identities.set(id, hash);
    records.set(hash, { missingVisual: true });
  }
  return { identities, records, assets };
};

const chapterDiff = (
  main: DocumentRenderModel,
  branch: DocumentRenderModel,
  mainImages: Map<string, string>,
  branchImages: Map<string, string>,
  mainReferences: Map<string, string>,
  branchReferences: Map<string, string>,
): DocumentCompareEntry[] => {
  const mainChapters = new Map(
    main.chapters.map((chapter) => [chapter.id, chapter]),
  );
  const branchChapters = new Map(
    branch.chapters.map((chapter) => [chapter.id, chapter]),
  );
  return [...new Set([...mainChapters.keys(), ...branchChapters.keys()])]
    .sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
    .flatMap((key) => {
      const before = mainChapters.get(key);
      const after = branchChapters.get(key);
      const beforeContent = (before?.content ?? []).map((node) =>
        normalizeNode(node, mainImages, mainReferences),
      );
      const afterContent = (after?.content ?? []).map((node) =>
        normalizeNode(node, branchImages, branchReferences),
      );
      if (
        before &&
        after &&
        serialized(beforeContent) === serialized(afterContent)
      )
        return [];
      const beforeText = textOf(before?.content ?? [], {
        preserveBlockBreaks: true,
      });
      const afterText = textOf(after?.content ?? [], {
        preserveBlockBreaks: true,
      });
      return [
        {
          key,
          status: !before
            ? ("added" as const)
            : !after
              ? ("removed" as const)
              : ("modified" as const),
          before: before ? tStringify(beforeContent) : undefined,
          after: after ? tStringify(afterContent) : undefined,
          beforeText,
          afterText,
          textUnchanged: !!before && !!after && beforeText === afterText,
          beforeNodes: before?.content,
          afterNodes: after?.content,
        },
      ];
    });
};

const tStringify = (value: unknown) =>
  JSON.stringify(canonical(value), null, 2);

export async function compareDocumentBranch(
  branchId: string,
): Promise<DocumentComparison> {
  const db = HighTexDB.getInstance();
  const branch = await db.documents.get(branchId);
  if (!branch?.parentId) throw new Error("Document is not a branch");
  const [before, after] = await Promise.all([
    comparisonSource(branch.parentId), comparisonSource(branchId),
  ]);
  const comparison = await compareDocumentModels(before.model, after.model, { main: before.data, branch: after.data });
  comparison.review = {
    id: branchId, mainId: before.data.id, parentRevision: after.data.parentRevision,
    main: before.revision, branch: after.revision,
  };
  return comparison;
}

/** Compare immutable models without importing either document into the workspace. */
export async function compareDocumentModels(
  mainModel: DocumentRenderModel,
  branchModel: DocumentRenderModel,
  documents: Pick<DocumentComparison, "main" | "branch"> = {
    main: mainModel.document as HighTexDocument,
    branch: branchModel.document as HighTexDocument,
  },
): Promise<DocumentComparison> {
  const { main, branch } = documents;
  const [mainImages, branchImages, mainReferences, branchReferences] =
    await Promise.all([
      imageIdentities(mainModel),
      imageIdentities(branchModel),
      Promise.resolve(referenceMaps(mainModel)),
      Promise.resolve(referenceMaps(branchModel)),
    ]);

  const sections: DocumentCompareSection[] = [
    {
      key: "document",
      entries: compareMaps(
        flatten({
          title: mainModel.document.title,
          altTitle: mainModel.document.altTitle,
          category: mainModel.document.category,
          keywords: mainModel.document.keywords,
        }),
        flatten({
          title: branchModel.document.title,
          altTitle: branchModel.document.altTitle,
          category: branchModel.document.category,
          keywords: branchModel.document.keywords,
        }),
      ),
    },
    {
      key: "config",
      entries: compareMaps(
        flatten(mainModel.config),
        flatten(branchModel.config),
      ),
    },
    {
      key: "profile",
      entries: compareMaps(
        flatten(mainModel.profile ?? {}),
        flatten(branchModel.profile ?? {}),
      ),
    },
    {
      key: "chapters",
      entries: chapterDiff(
        mainModel,
        branchModel,
        mainImages.identities,
        branchImages.identities,
        mainReferences.keyToIdentity,
        branchReferences.keyToIdentity,
      ),
    },
    {
      key: "images",
      entries: compareMaps(mainImages.records, branchImages.records).map((entry) => ({
        ...entry,
        assets: { main: mainImages.assets.get(entry.key), branch: branchImages.assets.get(entry.key) },
      })),
    },
    {
      key: "profilePicture",
      entries: compareMaps(
        new Map(
          mainModel.profilePicture
            ? [
                [
                  "profile picture",
                  await digest(mainModel.profilePicture.bytes),
                ],
              ]
            : [],
        ),
        new Map(
          branchModel.profilePicture
            ? [
                [
                  "profile picture",
                  await digest(branchModel.profilePicture.bytes),
                ],
              ]
            : [],
        ),
      ).map((entry) => ({
        ...entry,
        assets: { main: mainModel.profilePicture, branch: branchModel.profilePicture },
      })),
    },
    {
      key: "variables",
      entries: compareMaps(
        new Map(mainModel.variables.map(({ name, value }) => [name, value])),
        new Map(branchModel.variables.map(({ name, value }) => [name, value])),
      ),
    },
    {
      key: "aliases",
      entries: compareMaps(aliasMap(mainModel), aliasMap(branchModel)),
    },
    {
      key: "references",
      entries: compareMaps(mainReferences.records, branchReferences.records),
    },
  ].filter((section) => section.entries.length > 0);

  const summary: Record<CompareStatus, number> = {
    added: 0,
    removed: 0,
    modified: 0,
  };
  sections.forEach((section) =>
    section.entries.forEach((entry) => summary[entry.status]++),
  );
  return {
    main,
    branch,
    sections,
    summary,
    sources: { main: mainModel, branch: branchModel },
  };
}
