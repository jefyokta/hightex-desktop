import { useIPC } from "@/hooks/use-ipc";
import { CloudError } from "@/exception/cloud-error";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Exporter } from "@/utils/htx/exporter";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";

const sameScope = (
  source: CloudAcademicSource | undefined,
  session: CloudSession,
) =>
  !source ||
  (source.accountId === session.accountId &&
    source.serverUrl === session.serverUrl);

/** Prepare a cloud artifact without rewriting an unrelated local author's data. */
export const exportCloudArtifact = async (
  id: string,
  session: CloudSession,
  serverDocumentId: string | null,
) => {
  const db = HighTexDB.getInstance();
  const document = await db.documents.get(id);
  if (
    !document ||
    !sameScope(document.cloudAcademic, session) ||
    (serverDocumentId &&
      document.cloudAcademic &&
      document.cloudAcademic.serverDocumentId !== serverDocumentId)
  )
    throw new CloudError("academic_scope");
  const academic = await useIPC("hightex").hightex.cloud.academic.load({
    sessionId: session.sessionId,
    serverDocumentId,
  });
  if (
    (await useIPC("hightex").hightex.cloud.context()).sessionId !==
    session.sessionId
  )
    throw new CloudError("session_changed");
  await DocumentCategoryFormat.prepareForArchiveExport(id, db);
  return { ...(await new Exporter(id).exportForPush(academic)), academic };
};

/** Only a bound working document is refreshed. Review/archive readers never call this. */
export const refreshCloudAcademic = async (
  id: string,
  api = useIPC("hightex").hightex,
) => {
  const db = HighTexDB.getInstance();
  const document = await db.documents.get(id);
  let locked = Boolean(document?.cloudAcademic);
  try {
    locked = locked || (await api.cloud.academic.locked(id));
    if (!locked) return { locked: false };
    const session = await api.cloud.context();
    const binding = await api.cloud.binding(session.sessionId, id);
    if (!binding || !sameScope(document?.cloudAcademic, session))
      return { locked: true, error: "academic_scope" };
    const categories = await api.categories();
    if (
      document?.config.intern ||
      categories.find((item) => String(item.id) === document?.category)
        ?.variant === "intern"
    )
      return { locked: true, error: "kp_unsupported" };
    const data = await api.cloud.academic.load({
      sessionId: session.sessionId,
      serverDocumentId: binding.serverDocumentId,
    });
    if ((await api.cloud.context()).sessionId !== session.sessionId)
      throw new CloudError("session_changed");
    await db.cacheCloudAcademic(id, data);
    return { locked: true, suggestedDefenseDate: data.suggestedDefenseDate };
  } catch {
    return { locked, error: "academic_unavailable" };
  }
};
