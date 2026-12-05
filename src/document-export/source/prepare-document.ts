import type { DocumentExportInput } from "../document-render";
import { paginationGeometry } from "../../editor/pagination/options";
import { readExportDocument } from "./document-snapshot";
import { DocumentResources } from "../../document-engine/resources/document-resources";
import { Document } from "../../editor/document";
import { documentSnapshotModel } from "../../editor/document/snapshot-model";

export async function prepareDocumentExport(
  source: Document | string,
  signal: AbortSignal,
): Promise<DocumentExportInput> {
  const appearance = document.documentElement.className;
  const version = typeof source === "string" ? undefined : source.getVersion();
  const { data, model, sourceHash } = await readExportDocument(
    typeof source === "string" ? source : source.id,
    signal,
    version,
  );
  const category = structuredClone(
    await Document.resolveCategory(data.category),
  );
  signal.throwIfAborted();
  return {
    data,
    model: documentSnapshotModel(
      Document.fromSnapshot(data, category, version),
      model,
    ),
    category,
    baseGeometry: paginationGeometry(),
    resources: new DocumentResources(signal),
    appearance,
    sourceHash,
    version,
  };
}
