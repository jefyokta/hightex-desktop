import type { SnapshotSource } from "../src/review/snapshot-reader";
export {};
declare global {
  interface SnapshotPDFInput {
    file: Uint8Array;
    source: SnapshotSource;
    documentId: string;
  }
  interface SnapshotPDFPayload {
    snapshot: EditorPDFSnapshot;
    format?: CategoryPackageIdentity;
    keywords: string[];
    sha256: string;
    documentId: string;
    incomplete: boolean;
  }
  interface SnapshotPreviewFailure {
    error: string;
    minDesktopVersion?: string;
    description?: string;
    diagnostic?: string;
  }
  type SnapshotPreviewResult =
    | { snapshot: EditorPDFSnapshot; format?: CategoryPackageIdentity }
    | SnapshotPreviewFailure;

  interface SnapshotPrintAPI {
    init(request: string): Promise<SnapshotPDFInput>;
    result(request: string, payload: SnapshotPDFPayload): void;
    error(request: string, failure: SnapshotPreviewFailure): void;
  }
}
