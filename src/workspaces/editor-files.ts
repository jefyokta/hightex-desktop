import { DocumentSaving } from "@/editor/document/files/saving";
import { DocumentFileSource } from "@/editor/document/files/source";
import { desktopSource, writeDocumentArchive } from "./editor/archives";

// Manual saves and close requests must share the same renderer session.
export const documentFiles = new DocumentFileSource(desktopSource);
export const documentSaving = new DocumentSaving(documentFiles, writeDocumentArchive);
