import { createEditorFiles } from "@/editor/files";
import { desktopSource, writeDocumentArchive } from "./editor/archives";

export const { documentFiles, documentSaving } = createEditorFiles(desktopSource, writeDocumentArchive);
