import { refreshCloudAcademic } from "@/cloud/academic-data";
import type { EditorSessionHost } from "@/editor/session";
import { documentFiles } from "./editor-files";
import { editorCatalog } from "./editor/catalog";

export const desktopEditorHost: EditorSessionHost = {
  async prepareDraft(id, signal) {
    await documentFiles.load(id);
    if (!signal.aborted) await refreshCloudAcademic(id);
  },
  holdFormat: editorCatalog.hold,
};
