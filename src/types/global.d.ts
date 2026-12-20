import { Chapter } from "@/editor/chapter";
import { SnapshotRelation } from "@main/database/models/snapshot";
import { JSONContent } from "@tiptap/core";
import { CiteUtils } from "bibtex.js";
import type {
  AcademicCommittee as ImportedAcademicCommittee,
  AcademicPerson as ImportedAcademicPerson,
} from "@hightex/importer";

export {};

declare global {
  type Promisable<T = void> = T | Promise<T>;
  type ThemeMode = "light" | "dark" | "system";
  type SupportedLanguage = "en" | "id";
  type AcademicPerson = ImportedAcademicPerson;
  type AcademicCommittee = ImportedAcademicCommittee;

  interface LegacyProfile {
    name: string;
    nim: string;
    advisorName: string;
    advisorNip: string;
    secondAdvisor?: {
      name: string;
      nip: string;
    };
  }
  interface Profile extends LegacyProfile {
    cv: string;
    committee?: AcademicCommittee;
  }

  interface AuthorProfile extends Profile {
    picture?: Blob;
  }

  interface DocumentProfile extends AuthorProfile {
    isCloud: boolean;
    incomplete?: boolean;
  }

  interface ProfileAPI {
    cachedCloud(): Promise<Pick<Profile, "name" | "nim" | "cv"> | null>;
    get: () => Promise<DocumentProfile>;
    set: (profile: Partial<Profile>) => Promise<Profile>;
    reset: () => Promise<void>;
    picture: () => Promise<Uint8Array | false>;
    setPicture: (blob: Uint8Array | null) => Promise<void>;
    onChange?: (callback: () => void) => () => void;
  }
  type ConfigShape = {
    language: SupportedLanguage;
    theme: ThemeMode;

    previewer: {
      autoUpdate: boolean;
      layoutIndicator: boolean;
      scope: "full" | "current";
    };

    editor: {
      spellCheck?: boolean;
      preferCloudProfile?: boolean;
      scrollBar?: boolean;
      aliasHint?: boolean;
      tableResizeGuides?: boolean;
      /** Retained for saved-config compatibility; the editor always paginates. */
      pagination?: boolean;
    };
    export: {
      saveDialog: boolean;
      saveFolder: string;
      exportTimeout?: number;
    };
    zotero: {
      enabled: boolean;
      host: string;
      port: number;
    };
  };

  type ConfigSection = "editor" | "previewer" | "export" | "zotero";
  type ConfigPatch = Partial<Omit<ConfigShape, ConfigSection>> & {
    [Section in ConfigSection]?: Partial<ConfigShape[Section]>;
  };

  interface ConfigAPI {
    get(): ConfigShape | null;
    ready(): Promise<ConfigShape>;

    set(patch: ConfigPatch): Promise<ConfigShape>;
    reset(): Promise<ConfigShape>;

    key<K extends keyof ConfigShape>(key: K): Promise<ConfigShape[K]>;

    onChange(cb: (config: ConfigShape) => void): () => void;
  }

  type ZoteroItem = import("../../shared/zotero-contract").ZoteroItem;
  type ZoteroConnectionResult =
    import("../../shared/zotero-contract").ZoteroConnectionResult;
  interface ZoteroAPI {
    searchItems(
      host: string,
      port: number,
      query: string,
    ): Promise<ZoteroItem[]>;
    testConnection(host: string, port: number): Promise<ZoteroConnectionResult>;
    listItems(
      host: string,
      port: number,
      limit?: number,
    ): Promise<ZoteroItem[]>;
    exportBibtex(host: string, port: number, itemKey: string): Promise<string>;
  }
  type ExportPayloadChapter = { chapter: number; page: number };
  type ExportPayload = {
    title?: string;
    author?: string;
    chapters?: ExportPayloadChapter[];
    hasWm?: boolean;
    keywords?: string[];
    detail: Record<number, { start: number; end: number }>;
  };
  interface Window {
    externalReferences: import("../../shared/external-reference").ExternalReferencesAPI;
    application: {
      readonly isDev: boolean;
      restart(): Promise<void>;
      inspectElement(x: number, y: number): void;
      setProfileDraftBusy(busy: boolean): Promise<void>;
      readonly editorDocumentId?: string | null;
      onNavigate(callback: (route: string) => void): () => void;
    };
    workspaces: WorkspaceAPI;
    account: AccountAPI;
    snapshotPrint: SnapshotPrintAPI;
    session: {
      signIn(email: string, password: string): Promise<AuthResult<User>>;
      browser: {
        start(): Promise<AuthResult<BrowserLoginState>>;
        status(): Promise<BrowserLoginState>;
        cancel(): Promise<void>;
      };
      user(): Promise<User | false>;
      login(email: string, password: string): Promise<User | false>;
      logout(): Promise<{ revoked: boolean }>;
      onChange?: (cb: (u: User | false) => void) => () => void;
    };
    file: FileApi;
    editor: EditorAPI;
    hightex: HighTexCategoryAPI & {
      inbox: InboxAPI;
      lecturers: LecturerDirectoryAPI;
      submission: {
        revisions: import("../../shared/guidance-contract").GuidanceAPI;
        preview(request: string, input: SnapshotPDFInput): Promise<SnapshotPreviewResult>;
        releasePreview(request: string): Promise<void>;
        pdf(request: string): Promise<{ path: string } | SnapshotPreviewFailure | null>;
        advisor: AdvisorAPI;
        context(): Promise<SubmissionResult<ReviewSession>>;
        list(): Promise<SubmissionResult<SubmissionList>>;
        recipients(input: {
          sessionId: string;
        }): Promise<SubmissionResult<SubmissionRecipients>>;
        history(input: {
          sessionId: string;
          documentId: string;
        }): Promise<SubmissionResult<SubmissionHistory>>;
        detail(input: {
          sessionId: string;
          documentId: string;
          submissionId: string;
        }): Promise<SubmissionResult<SubmissionDetail>>;
        workflow: SubmissionWorkflowAPI;
        file(input: {
          sessionId: string;
          submissionId: string;
          documentId: string;
        }): Promise<SubmissionResult<SubmissionSnapshot>>;
      };
      document(): Promise<{ document: HighTexDocument }>;
      prefetch(): Promise<StartupPrefetchResult>;
      onPrefetchProgress(
        cb: (data: { status: string; progress?: number }) => void,
      ): () => void;
      onPdfProgress(
        cb: (data: {
          status: string;
          progress?: number;
          requestId?: string;
        }) => void,
      ): () => void;
      serverUrl(path?: string): Promise<string>;
      profile(): Promise<DocumentProfile>;
      onOpenFile(cb: (file: string) => void): () => void;
      readFile(filePath: string): Promise<NonSharedBuffer>;
      version(): Promise<string>;
      onboarding: {
        status(): Promise<OnboardingStatus>;
        acknowledge(guides: GuideAcknowledgment[]): Promise<OnboardingStatus>;
        acknowledgeProfileSetup(): Promise<OnboardingStatus>;
      };
      startupUpdates: {
        status(): Promise<StartupUpdatesStatus>;
        acknowledge(): Promise<StartupUpdatesStatus>;
      };
      reportError(payload: {
        title: string;
        description: string;
      }): Promise<unknown>;
      saveContentError(props: {
        content: JSONContent;
        fileName: string;
        error?: any;
      }): Promise<void>;
      snapshot: SnapshotApi;
      cloud: CloudAPI;
    };

    config: ConfigAPI;
    zotero: ZoteroAPI;
    sharing: SharingAPI;
    //cmn ada di frame yach
    /**
     * @deprecated
     */
    inFrame: boolean;
    current: Chapter;
    cites: CiteRecord[];
    profile: ProfileAPI;
    dialog: {
      selectFolder(): Promise<string | undefined>;
    };
    updater: {
      check(manual?: boolean): Promise<UpdaterStatus>;
      install(): Promise<{
        ok: boolean;
        cancelled?: boolean;
        message?: string;
      }>;
      onStatus(cb: (status: UpdaterStatus) => void): () => void;
      download(): Promise<void>;
    };
    confirm: (msg: string) => Promise<boolean>;
    alert: (msg: string) => Promise<void>;
  }

  type UpdaterStatus =
    | { status: "disabled"; reason: string; manual: boolean }
    | { status: "checking"; manual: boolean }
    | { status: "available"; info: UpdaterInfo; manual: boolean }
    | { status: "not-available"; info: UpdaterInfo; manual: boolean }
    | { status: "downloading"; progress: UpdaterProgress; manual: boolean }
    | {
        status: "downloaded";
        info: UpdaterDownloadedInfo;
        manual: boolean;
        retry?: boolean;
      }
    | { status: "installing"; manual: boolean }
    | { status: "error"; message: string; manual: boolean };

  interface UpdaterInfo {
    version: string;
    releaseName?: string | null;
    releaseNotes?: string | unknown[] | null;
    releaseDate: string;
  }

  interface UpdaterDownloadedInfo extends UpdaterInfo {
    downloadedFile: string;
  }

  interface UpdaterProgress {
    total: number;
    delta: number;
    transferred: number;
    percent: number;
    bytesPerSecond: number;
  }

  interface SharingAPI {
    stop(): Promisevoid<void>;
    start(
      payload: SharingPayload,
    ): Promise<
      Omit<SharingInformation, "document"> | { message: string; name: string }
    >;
    info(): Promise<SharingInformation | undefined>;
    html(id: string): Promise<Snapshot>;
    getSnapshot(): Promise<Snapshot>;
    wifi: {
      current(): Promise<WifiInformation | null>;
      connect(
        ssid: string,
        pass: string,
      ): Promise<{
        changed: boolean;
        network: WifiInformation;
      }>;
      scan(): Promise<WifiInformation[]>;
    };
  }

  interface SnapshotApi {
    document(
      documentId: string,
    ): Promise<WithRelation<SnapshotEntity, SnapshotRelation, "comments">[]>;
    all(): Promise<
      WithRelation<SnapshotEntity, SnapshotRelation, "comments">[]
    >;
    get(
      snapId: string,
    ): Promise<
      WithRelation<SnapshotEntity, SnapshotRelation, "comments"> | undefined
    >;
  }

  interface FileApi {
    save(fileName: string, file: Uint8Array): Promise<string>;
    openPath(path: string): Promise<string>;
    openExternal(url: string): Promise<void>;
    showInFolder(path: string): Promise<void>;
    openFolder(folderPath: string): Promise<void>;
    getPath(file: File): Promise<string>;
    getUserDataPath(): Promise<string>;
  }

  interface EditorArchiveSnapshot {
    buffer: Uint8Array;
    fileName: string;
    filePath?: string;
  }
  type DocumentSaveMode = "save" | "save-as";
  type DocumentSaveErrorCode =
    | "permission"
    | "disk-full"
    | "unavailable"
    | "changed"
    | "io"
    | "local-cache"
    | "local-storage";
  interface DocumentSaveFailure {
    code: DocumentSaveErrorCode;
    detail: string;
    filePath?: string;
  }
  type DocumentSaveResult =
    | { status: "saved"; filePath: string; savedAt: number }
    | { status: "cancelled"; reason?: "external-change" | "source-missing" }
    | { status: "reload" }
    | { status: "failed"; error: DocumentSaveFailure };

  interface EditorAPI {
    locateSource(): Promise<string | undefined>;
    reloadSource(): Promise<void>;
    sourceFile(
      documentId: string,
      storedPath?: string,
    ): Promise<string | undefined>;
    ready(buffer: Uint8Array, source?: Uint8Array): Promise<void>;
    onCloseState(callback: (locked: boolean) => void): () => void;
    onFlush(
      callback: (
        request: string,
        documentId: string,
        archive?: boolean | "save",
      ) => void,
    ): () => void;
    completeFlush(
      request: string,
      error?: string,
      snapshot?: EditorArchiveSnapshot,
    ): void;
    open(
      documentId: string,
      file?: string,
      targetRoute?: string,
    ): Promise<void>;
    openProfile(): Promise<void>;
    openWorkspaceSection(section: "cloud" | "submissions" | "categories" | import("../../shared/application-navigation").ReviewRoute): Promise<void>;
    has(documentId: string): Promise<boolean>;
    flush(documentId: string): Promise<void>;
    save(
      buffer: Uint8Array,
      fileName: string,
      mode?: DocumentSaveMode,
    ): Promise<DocumentSaveResult>;
  }
}
