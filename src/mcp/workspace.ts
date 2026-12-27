import { HighTexDB } from "@/editor/storage/hightex-db";
import { t } from "@/utils/lang";

export async function checkWorkspace(id: string, authorize = false) {
  const db = HighTexDB.getInstance();
  return db.transaction(authorize ? "rw" : "r", db.documents, async () => {
    const branch = await db.documents.get(id);
    if (!branch?.parentId || !branch.parentRevision || branch.recovery ||
        (!authorize && !branch.agentWorkspace)) throw Error(t("writing.unavailable"));
    const parent = await db.documents.get(branch.parentId);
    if (!parent || parent.parentId || parent.recovery) throw Error(t("writing.unavailable"));
    if (authorize && !branch.agentWorkspace) await db.documents.update(id, { agentWorkspace: true });
    return branch;
  });
}
