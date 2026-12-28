import type { DocumentExportInput } from "../document-render";
import { paginationGeometry } from "../../pagination-engine/options";
import { readExportDocument } from "./document-snapshot";
import { DocumentResources } from "../../document-engine/resources/document-resources";
import { Document } from "../../editor/document";
import { documentSnapshotModel } from "../../editor/document/snapshot-model";
import { DocumentCategoryFormat } from "../../editor/storage/document-category-format";
import type { CategoryFormat } from "@/document-engine/category";
import { useIPC } from "@/hooks/use-ipc";
import { HighTexDB } from "../../editor/storage/hightex-db";

export async function prepareDocumentExport(
  source: Document | string,
  signal: AbortSignal,
  { preview, includeBundled = false, includeDraft = false }: { preview?: CategoryFormat; includeBundled?: boolean; includeDraft?: boolean } = {},
): Promise<DocumentExportInput> {
  const appearance = document.documentElement.className;
  const version = typeof source === "string" ? undefined : source.getVersion();
  const latestPolicy = !preview && !includeBundled && !version && useIPC("hightex").hightex?.latestCategoryFormat;
  const openElsewhere = Boolean(latestPolicy && typeof source === "string" &&
    await useIPC("editor").editor?.has?.(source));
  if (latestPolicy && typeof source === "string" && !openElsewhere) {
    await DocumentCategoryFormat.prepareStored(source, HighTexDB.getInstance());
    signal.throwIfAborted();
  }
  const { data, model, sourceHash } = await readExportDocument(
    typeof source === "string" ? source : source.id,
    signal,
    version,
    includeDraft,
  );
  if (preview && String(preview.category.id) !== data.category)
    throw Error("HXC preview does not match this document");
  const known = typeof source === "string" ? undefined : source.categoryFormat;
  if (latestPolicy && (openElsewhere || typeof source !== "string"))
    await DocumentCategoryFormat.assertExportRevision(data, known?.identity.digest ?? data.categoryFormat?.digest, signal);
  const format = preview ?? await (includeBundled
    ? DocumentCategoryFormat.read(data, known)
    : DocumentCategoryFormat.readCustom(data, known));
  return prepareFrozenDocument({ data, model, sourceHash, appearance, version }, signal, format);
}

export async function prepareFrozenDocument(
  { data, model, sourceHash, appearance, version }: Pick<DocumentExportInput, "data" | "model" | "sourceHash" | "appearance" | "version">,
  signal: AbortSignal,
  format?: CategoryFormat,
): Promise<DocumentExportInput> {
  const category = structuredClone(format?.category ?? await Document.resolveCategory(data.category, data));
  signal.throwIfAborted();
  return {
    data,
    model: documentSnapshotModel(
      Document.fromSnapshot(data, category, version, format),
      model,
    ),
    category,
    format,
    baseGeometry: paginationGeometry(),
    resources: new DocumentResources(signal, format?.presentation?.digest),
    appearance,
    sourceHash,
    version,
  };
}
