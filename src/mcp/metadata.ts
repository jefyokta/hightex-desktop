import type { MetadataChange } from "../../shared/writing";
import { documentDrafts } from "@/editor/document-drafts";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { sha256Text } from "@/utils/sha256";
import { t } from "@/utils/lang";
import { checkWorkspace } from "./workspace";

export type Metadata = Pick<HighTexDocument, "title" | "altTitle" | "keywords">;

export function metadataOf({ title, altTitle, keywords }: Metadata): Metadata {
  return { title, altTitle, keywords: { indonesian: [...(keywords?.indonesian ?? [])], english: [...(keywords?.english ?? [])] } };
}

export function metadataRevision(id: string, fields: Metadata) {
  return sha256Text(JSON.stringify([id, metadataOf(fields)]));
}

export function patchedMetadata(before: Metadata, patch: MetadataChange["patch"]): Metadata {
  return metadataOf({
    title: patch.title ?? before.title,
    altTitle: patch.altTitle ?? before.altTitle,
    keywords: {
      indonesian: patch.keywords?.indonesian ?? before.keywords.indonesian,
      english: patch.keywords?.english ?? before.keywords.english,
    },
  });
}

// Check the stored values inside the same IndexedDB transaction as the settings write.
// The live settings panel can also hold edits that are not yet in IndexedDB.
export async function saveMetadata(id: string, before: Metadata, after: Metadata,
  workspace: boolean, checkSession: () => void) {
  const db = HighTexDB.getInstance();
  const original = await db.documents.get(id);
  if (!original) throw Error(t("writing.unavailable"));
  await db.updateDocumentDraft({ ...original, ...after }, { ...original, ...before }, {
    keywords: true,
    async checkCurrent(current) {
      if (workspace) await checkWorkspace(id);
      checkSession();
      if (documentDrafts.has(id)) throw Error(t("writing.pendingSettings"));
      if (JSON.stringify(metadataOf(current)) !== JSON.stringify(before))
        throw Error(t("writing.metadataChanged"));
    },
  });
}
