import { CloudError } from "@/exception/cloud-error";
import { parseHighTex, HighTexImportError } from "@hightex/importer";
import { prepareDraftImport } from "@/utils/htx/draft-transfer";
import { supportedNodes, supportedMarks } from "@/utils/htx/content-policy";
import { contentFingerprint } from "@/utils/htx/content-fingerprint";
export {
  captureDraft,
  draftRevision,
  installDraft as installCloudDraft,
  rollbackDraft as rollbackCloudDraft,
} from "@/utils/htx/draft-transfer";
export type { DraftState, PreparedDraft } from "@/utils/htx/draft-transfer";

/** Parse through the shared importer; cloud state and persistence stay in the app. */
export async function prepareCloudDraft(
  file: Uint8Array,
  id: string,
  categories: Category[],
  previousDocument?: HighTexDocument,
) {
  let model;
  try {
    model = parseHighTex(file, {
      allowedNodes: [...supportedNodes],
      allowedMarks: [...supportedMarks],
    });
  } catch (error) {
    if (error instanceof HighTexImportError) {
      const code =
        error.code === "unsupported_version" ||
        error.code === "unsupported_format"
          ? "unsupported_content"
          : "invalid_archive";
      throw new CloudError(code, { cause: error });
    }
    throw error;
  }
  if (!model.chapters.length) throw new CloudError("invalid_archive");
  const hash = await contentFingerprint(model);
  return prepareDraftImport(
    model,
    id,
    categories,
    `cloud_${id}_${hash.slice(0, 16)}_`,
    { previousDocument },
  );
}
