import type { JSONContent } from "@tiptap/core";

export interface ChapterBuffer {
  id: string;
  content: JSONContent[];
}

export interface EditingChapter {
  snapshot(): ChapterBuffer | undefined;
  isInitial(): boolean;
  flush(): Promise<void>;
}

export interface DocumentSourceHost {
  resolvePath(documentId: string, storedPath?: string): Promise<string | undefined>;
  readArchive(path: string): Promise<Uint8Array<ArrayBuffer>>;
  locateSource(): Promise<string | undefined>;
  reloadEditor(): Promise<void>;
}

export type WriteDocumentArchive = (
  buffer: Uint8Array,
  fileName: string,
  mode: DocumentSaveMode,
) => Promise<DocumentSaveResult>;

export type ExportDocumentArchive = (
  buffer: Uint8Array,
  fileName: string,
  showDialog?: boolean,
) => Promise<{ canceled: boolean; filePath?: string }>;

export interface DocumentFileStatus {
  path?: string;
  savedAt?: number;
  missing: boolean;
  modified: boolean;
}

export interface DocumentSaveState extends DocumentFileStatus {
  ready: boolean;
  saving: boolean;
  error?: DocumentSaveFailure;
  externalChanged?: boolean;
}

export interface FileBaseline {
  filePath: string;
  documentId: string;
  draftRevision: string;
  savedAt?: number;
  presentationRevision?: string;
  categoryFormatDigest?: string;
}

export type RecoveryDocument = HighTexDocument & {
  recovery: NonNullable<HighTexDocument["recovery"]>;
};
