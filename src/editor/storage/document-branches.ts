import { editorCatalog } from "@/workspaces/editor/catalog";
import { editorWindows } from "@/workspaces/editor/windows";
import { HighTexDB } from "./hightex-db";
import { editorNotifications } from "@/editor/notifications";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import { SchemaWritter } from "@/utils/htx/schema/schema-writter";
import { Exporter, type LocalDocumentArchive } from "@/utils/htx/exporter";
import { archiveSha256, readImportModel } from "@/utils/htx/import-model";
import { contentFingerprint } from "@/utils/htx/content-fingerprint";
import { getWorkspaceAuthorProfile } from "@/utils/document-profile";
import { writeProfileEntries } from "@/utils/htx/profile";
import { DocumentCategoryFormat } from "./document-category-format";
import { zipSync } from "fflate";
import { documentRecoveries } from "../document/files/recoveries";
import { comparisonSource, type BranchReview } from "./document-comparison";
import {
  captureDraft,
  installDraft,
  prepareDraftImport,
} from "@/utils/htx/draft-transfer";

const REVISION_PREFIX = "document-v1:";
export const documentBranchRevision = async (buffer: Uint8Array) => {
  const model = readImportModel(buffer);
  const workspace = await getWorkspaceAuthorProfile();
  const { title, altTitle, category, keywords } = model.document;
  // Workspace identity changes apply to both versions. Cloud academic
  // assignment changes still participate in conflicts through the exported profile.
  const profile = model.profile;
  const revision = {
    title,
    altTitle,
    category,
    keywords,
    content: await contentFingerprint(model),
    academic: workspace.isCloud
      ? {
          advisorName: profile?.advisorName,
          advisorNip: profile?.advisorNip,
          secondAdvisor: profile?.secondAdvisor,
          committee: profile?.committee,
        }
      : undefined,
  };
  return (
    REVISION_PREFIX +
    (await archiveSha256(new TextEncoder().encode(JSON.stringify(revision))))
  );
};

const matchesLegacyRevision = async (
  archive: Awaited<ReturnType<Exporter["buildExport"]>>,
  branch: HighTexDocument,
) => {
  if ((await archiveSha256(archive.buffer)) === branch.parentRevision)
    return true;
  if (!branch.profile) return false;
  const workspace = await getWorkspaceAuthorProfile();
  const profile = workspace.isCloud
    ? {
        ...archive.document.profile!,
        name: branch.profile.name,
        nim: branch.profile.nim,
        cv: branch.profile.cv,
        picture: branch.profile.picture,
      }
    : branch.profile;
  // Older branches retain their original author snapshot. Reconstruct only
  // identity entries and still require the complete archive to match its hash.
  const entries = { ...archive.entries };
  delete entries["files/profile.json"];
  delete entries["files/assets/profile.webp"];
  Object.assign(entries, await writeProfileEntries(profile));
  const buffer = zipSync(
    Object.fromEntries(
      Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)),
    ),
    { level: 9, mtime: new Date(1980, 0, 1) },
  );
  return (await archiveSha256(buffer)) === branch.parentRevision;
};

/** Old parent digests included unused global and document-owned references.
 * Rebuild that exact input for conflict checks only, never for file output. */
export async function matchesParent(
  archive: Awaited<ReturnType<Exporter["buildExport"]>>,
  branch: HighTexDocument,
  db: HighTexDB,
) {
  const matches = async (candidate: typeof archive) =>
    branch.parentRevision?.startsWith(REVISION_PREFIX)
      ? (await documentBranchRevision(candidate.buffer)) === branch.parentRevision
      : matchesLegacyRevision(candidate, branch);
  if (await matches(archive)) return true;

  const used = readImportModel(archive.buffer).references;
  const extra = await db.cite.filter(({ documentId, key }) =>
    (!documentId || documentId === archive.document.id) && !Object.prototype.hasOwnProperty.call(used, key)
  ).toArray();
  if (!extra.length) return false;
  const references = [...Object.entries(used).map(([key, bib]) => ({ key, bib })), ...extra];
  references.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  const writer = new SchemaWritter();
  writer.putReference(references);
  const entries = { ...archive.entries, ...writer.getEntries() };
  return matches({
    ...archive,
    entries,
    buffer: zipSync(entries, { level: 9, mtime: new Date(1980, 0, 1) }),
  });
}

export async function listDocumentBranches(
  documentId: string,
): Promise<HighTexDocument[]> {
  const db = HighTexDB.getInstance();
  const current = await db.documents.get(documentId);
  if (!current) {
    throw new ShouldNotified({
      message: t("editor.branches.source_missing"),
      description: t("editor.branches.source_missing_description"),
    });
  }
  const root = current.parentId
    ? await db.documents.get(current.parentId)
    : current;
  if (!root) {
    throw new ShouldNotified({
      message: t("editor.branches.source_missing"),
      description: t("editor.branches.source_missing_description"),
    });
  }
  const branches = await db.documents
    .where("parentId")
    .equals(root.id)
    .toArray();
  return [
    root,
    ...branches.sort((a, b) =>
      (a.branchName ?? a.title).localeCompare(b.branchName ?? b.title, "en", {
        sensitivity: "base",
      }),
    ),
  ];
}

export async function createDocumentBranch(
  sourceDocumentId: string,
  branchName: string,
  options?: { agentWorkspace: boolean },
): Promise<HighTexDocument> {
  const name = branchName.trim();
  if (!name) {
    throw new ShouldNotified({
      message: t("editor.branches.name_required"),
      description: t("editor.branches.name_required_description"),
    });
  }
  if (name.length > 64) {
    throw new ShouldNotified({
      message: t("editor.branches.name_too_long"),
      description: t("editor.branches.name_too_long_description"),
    });
  }

  const db = HighTexDB.getInstance();
  const source = await db.documents.get(sourceDocumentId);
  if (!source) {
    throw new ShouldNotified({
      message: t("editor.branches.source_missing"),
      description: t("editor.branches.source_missing_description"),
    });
  }

  const rootId = source.parentId || source.id;
  if (source.parentId) {
    throw new ShouldNotified({
      message: t("editor.branches.fork_from_main"),
      description: t("editor.branches.fork_from_main_description"),
    });
  }
  const siblings = await db.documents
    .where("parentId")
    .equals(rootId)
    .toArray();
  if (
    siblings.some(
      (document) =>
        document.branchName?.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  )
    throw new ShouldNotified({
      message: t("editor.branches.name_exists", { name }),
      description: t("editor.branches.name_exists_description"),
    });

  const archive = await new Exporter(sourceDocumentId).buildExport();
  const parentRevision = await documentBranchRevision(archive.buffer);
  const prepared = await prepareDocumentBranch(
    archive.document,
    name,
    archive,
    parentRevision,
  );
  const before = await captureDraft(db, prepared.state.document.id);
  if (options?.agentWorkspace) prepared.state.document.agentWorkspace = true;
  await installDraft(db, prepared, before);
  editorNotifications.dispatch("document:updated", {
    document: prepared.state.document,
  });
  return prepared.state.document;
}

/** Prepare an independent branch from a frozen archive, without warming an editor. */
export async function prepareDocumentBranch(
  source: HighTexDocument,
  name: string,
  archive: Uint8Array | LocalDocumentArchive,
  parentRevision?: string,
) {
  const id = crypto.randomUUID();
  const categories = await editorCatalog.list();
  const prepared = await prepareDraftImport(
    archive instanceof Uint8Array ? readImportModel(archive) : archive,
    id,
    categories,
    `branch_${id}_`,
    { previousDocument: source, deferCategoryResolution: true },
  );
  prepared.state.document.parentId = source.parentId || source.id;
  prepared.state.document.branchName = name;
  prepared.state.document.parentRevision = parentRevision;
  prepared.state.document.authorProfileMode = "workspace";
  delete prepared.state.document.file;
  delete prepared.state.document.cloudAcademic;
  return prepared;
}

export class MainChanged extends ShouldNotified {
  constructor() {
    super({
      message: t("editor.branches.merge_conflict"),
      description: t("editor.branches.merge_conflict_description"),
    });
  }
}

function sameFormat(main: HighTexDocument, branch: HighTexDocument) {
  return main.category === branch.category &&
    DocumentCategoryFormat.pinnedIdentity(main)?.digest === DocumentCategoryFormat.pinnedIdentity(branch)?.digest;
}

export async function branchMergeMode(main: HighTexDocument, branch: HighTexDocument) {
  if (!sameFormat(main, branch)) return "incompatible";
  const archive = await new Exporter(main.id).buildExport();
  return await matchesParent(archive, branch, HighTexDB.getInstance()) ? "merge" : "overwrite";
}

export async function mergeDocumentBranch(
  branchId: string,
  review?: BranchReview,
  mode: "merge" | "overwrite" = "merge",
) {
  const db = HighTexDB.getInstance();
  const branch = await db.documents.get(branchId);
  if (!branch?.parentId || !branch.parentRevision || ((branch.agentWorkspace || mode === "overwrite") && !review) ||
      (review && (review.id !== branchId || review.mainId !== branch.parentId ||
        review.parentRevision !== branch.parentRevision))) {
    throw new ShouldNotified({
      message: t("editor.branches.merge_unavailable"),
      description: t("editor.branches.merge_unavailable_description"),
    });
  }
  const main = await db.documents.get(branch.parentId);
  if (!main) {
    throw new ShouldNotified({
      message: t("editor.branches.source_missing"),
      description: t("editor.branches.source_missing_description"),
    });
  }
  if (!sameFormat(main, branch)) {
    throw new ShouldNotified({
      message: t("editor.branches.merge_unavailable"),
      description: t("editor.branches.format_mismatch"),
    });
  }
  if (
    editorWindows.available &&
    (await editorWindows.isOpen(main.id))
  ) {
    throw new ShouldNotified({
      message: t("editor.branches.close_main"),
      description: t("editor.branches.close_main_description"),
    });
  }

  const before = await captureDraft(db, main.id);
  const mainArchive = await new Exporter(main.id).buildExport();
  if (mode !== "overwrite" && !(await matchesParent(mainArchive, branch, db)))
    throw new MainChanged();

  const verify = async () => {
    if (!review) return;
    const [left, right] = await Promise.all([comparisonSource(main.id), comparisonSource(branchId)]);
    if (left.revision !== review.main || right.revision !== review.branch ||
        right.data.parentRevision !== branch.parentRevision || right.data.parentId !== main.id)
      throw new ShouldNotified({ message: t("editor.branches.compare_stale"), description: t("editor.branches.compare_refresh") });
  };
  await verify();
  const branchArchive = await new Exporter(branch.id).buildExport();
  const categories = await editorCatalog.list();
  const prepared = await prepareDraftImport(
    branchArchive,
    main.id,
    categories,
    `merge_${main.id}_${crypto.randomUUID()}_`,
    { previousDocument: main },
  );
  prepared.state.document.parentId = null;
  prepared.state.document.branchName = undefined;
  prepared.state.document.parentRevision = undefined;
  prepared.state.document.file = main.file;
  prepared.state.document.cloudAcademic = main.cloudAcademic;
  await documentRecoveries.preserve(main, mainArchive);
  if (editorWindows.available && await editorWindows.isOpen(main.id))
    throw new ShouldNotified({ message: t("editor.branches.close_main"), description: t("editor.branches.close_main_description") });
  await installDraft(db, prepared, before, async () => {
    const latest = await db.documents.get(branchId);
    if (!latest || latest.parentRevision !== branch.parentRevision || (latest.agentWorkspace && !review))
      throw new ShouldNotified({ message: t("editor.branches.compare_stale"), description: t("editor.branches.compare_refresh") });
    if (review) await verify();
  });
  const mergedArchive = await new Exporter(main.id).buildExport();
  await db.documents.update(branch.id, {
    parentRevision: await documentBranchRevision(mergedArchive.buffer),
  });
  editorNotifications.dispatch("document:updated", {
    document: prepared.state.document,
  });
  return prepared.state.document;
}
