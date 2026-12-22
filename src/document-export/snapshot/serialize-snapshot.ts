import { sha256Text } from "@/utils/sha256";
import { layoutCheckpoint } from "@/document-engine/layout/checkpoint";
import type { DocumentResourceContext } from "@/document-engine/resources/contracts";
import { editorPDFIdentity } from "../../../shared/editor-pdf-contract";
import { editorPDFPresentation } from "./presentation";
import { abortable } from "@/utils/abortable";
import { EditorPDFPresentationChanged } from "@/exception/editor-pdf-state-error";

type SnapshotMetadata = Omit<
  EditorPDFSnapshot,
  "html" | "presentation" | "fingerprint" | "pages"
>;

export async function serializeDocumentHTML(
  root: HTMLElement,
  resources: DocumentResourceContext,
  appearance: string,
  signal: AbortSignal,
  viewportCSS = "",
) {
  const css = await abortable(resources.styles(), signal);
  signal.throwIfAborted();
  const page = document.implementation.createHTMLDocument();
  const { documentElement, head, body } = page;
  // Only the print host needs to parse the embedded CSS. Keep the serialization
  // tree detached so Chromium doesn't build a second stylesheet here.
  documentElement.remove();
  documentElement.className = appearance;
  documentElement.lang = "id";
  const style = page.createElement("style");
  style.textContent = viewportCSS ? css + "\n" + viewportCSS : css;
  head.append(style);
  const content = root.cloneNode(true) as HTMLElement;
  content.removeAttribute("style");
  body.append(content);
  return "<!doctype html>" + documentElement.outerHTML;
}

/** Serialize ready content once; callers supply the context bank to record geometry. */
export async function serializePDFSnapshot(
  root: HTMLElement,
  metadata: SnapshotMetadata,
  resources: DocumentResourceContext,
  appearance: string,
  signal: AbortSignal,
  presentationRoot = root,
): Promise<EditorPDFSnapshot> {
  const checkpoint = layoutCheckpoint(signal);
  const html = await serializeDocumentHTML(root, resources, appearance, signal);
  const snapshot: EditorPDFSnapshot = {
    ...metadata,
    pages: metadata.projection.views.length,
    html,
    presentation: editorPDFPresentation(presentationRoot),
    fingerprint: "",
  };
  await checkpoint();
  const identity = editorPDFIdentity(snapshot);
  await checkpoint();
  snapshot.fingerprint = await sha256Text(identity);
  resources.assertCurrent();
  if (document.documentElement.className !== appearance)
    throw new EditorPDFPresentationChanged();
  return snapshot;
}
