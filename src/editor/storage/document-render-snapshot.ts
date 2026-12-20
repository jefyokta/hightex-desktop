import { readDocumentSnapshot } from "./document-snapshot";
import { abortable } from "@/utils/abortable";
import { documentDrafts } from "@/editor/document-drafts";
import {
  getWorkspaceAuthorProfile,
  resolveAuthorProfile,
} from "@/utils/document-profile";

/** Freeze stored content with the same workspace author shown by the editing application. */
export async function readDocumentRenderSnapshot(
  documentId: string,
  signal: AbortSignal,
  { includeDraft = false, liveEditor = false }: { includeDraft?: boolean; liveEditor?: boolean } = {},
) {
  const pending = includeDraft ? documentDrafts.get(documentId) : undefined;
  const snapshot = await abortable(readDocumentSnapshot(documentId, {
    draft: pending?.document,
    draftOriginal: pending?.original,
    keywords: includeDraft,
    liveEditor,
  }), signal);
  const profile = await abortable(getWorkspaceAuthorProfile(), signal);
  snapshot.document = {
    ...snapshot.document,
    profile: resolveAuthorProfile(snapshot.document, profile),
    authorProfileMode: "workspace",
  };
  return snapshot;
}
