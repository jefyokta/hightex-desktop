import { ipcRenderer, contextBridge, webUtils } from "electron";

contextBridge.exposeInMainWorld("externalReferences", {
  pending: () => ipcRenderer.invoke("external-references:pending"),
  dismiss: (id) => ipcRenderer.invoke("external-references:dismiss", id),
  complete: (id, result) =>
    ipcRenderer.invoke("external-references:complete", id, result),
  onChange(callback) {
    const listener = () => callback();
    ipcRenderer.on("external-references:changed", listener);
    return () =>
      ipcRenderer.removeListener("external-references:changed", listener);
  },
} satisfies Window["externalReferences"]);

contextBridge.exposeInMainWorld("editorPDFExperimental", {
  onProgress(requestId, callback) {
    const listener = (
      _event: Electron.IpcRendererEvent,
      id: string,
      progress: EditorPDFProgress,
    ) => {
      if (id === requestId) callback(progress);
    };
    ipcRenderer.on("experimental:editor-pdf:progress", listener);
    return () =>
      ipcRenderer.removeListener("experimental:editor-pdf:progress", listener);
  },
  debug: (snapshot, requestId) =>
    ipcRenderer.invoke("experimental:editor-pdf:debug", snapshot, requestId),
  export: (snapshot, requestId) =>
    ipcRenderer.invoke("experimental:editor-pdf:export", snapshot, requestId),
  generate: (snapshot, requestId) =>
    ipcRenderer.invoke("experimental:editor-pdf:generate", snapshot, requestId),
  cancel: (requestId) =>
    ipcRenderer.invoke("experimental:editor-pdf:cancel", requestId),
  init: (request) =>
    ipcRenderer.invoke(`experimental:editor-pdf:init:${request}`),
  ready: (request, fingerprint, pages) =>
    ipcRenderer.send(
      "experimental:editor-pdf:ready",
      request,
      fingerprint,
      pages,
    ),
  error: (request, message) =>
    ipcRenderer.send("experimental:editor-pdf:error", request, message),
} satisfies EditorPDFExperimentalAPI);

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld("ipcRenderer", {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args;
    return ipcRenderer.on(channel, (event, ...args) =>
      listener(event, ...args),
    );
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args;
    return ipcRenderer.off(channel, ...omit);
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args;
    return ipcRenderer.send(channel, ...omit);
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args;
    return ipcRenderer.invoke(channel, ...omit);
  },

  // You can expose other APTs you need here.
  // ...
});

contextBridge.exposeInMainWorld("workspaces", {
  state: () => ipcRenderer.invoke("workspaces:state"),
  onChange(callback: () => void) {
    const listener = () => callback();
    ipcRenderer.on("workspaces:changed", listener);
    return () => ipcRenderer.removeListener("workspaces:changed", listener);
  },
  create: (input: { name: string; type: "local" | "cloud" }) =>
    ipcRenderer.invoke("workspaces:create", input),
  beginCloudBinding: (id: string) =>
    ipcRenderer.invoke("workspaces:cloud:begin", id),
  cancelCloudBinding: (id: string) =>
    ipcRenderer.invoke("workspaces:cloud:cancel", id),
  rename: (id: string, name: string) =>
    ipcRenderer.invoke("workspaces:rename", id, name),
  delete: (id: string) => ipcRenderer.invoke("workspaces:delete", id),
  switch: (id: string) => ipcRenderer.invoke("workspaces:switch", id),
  migrationPreview: (snapshot: WorkspaceDataSnapshot) =>
    ipcRenderer.invoke("workspaces:migration:preview", snapshot),
  migrate: (resolutions: Record<string, string>) =>
    ipcRenderer.invoke("workspaces:migration:run", resolutions),
  migrationTarget: () => ipcRenderer.invoke("workspaces:migration:target"),
  migrationVerified: (hash: string) =>
    ipcRenderer.invoke("workspaces:migration:verified", hash),
  onMigrationProgress(
    callback: (progress: WorkspaceMigrationProgress) => void,
  ) {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: WorkspaceMigrationProgress,
    ) => callback(progress);
    ipcRenderer.on("workspaces:migration:progress", listener);
    return () =>
      ipcRenderer.removeListener("workspaces:migration:progress", listener);
  },
});

let pendingApplicationRoute: string | undefined;
const applicationNavigationListeners = new Set<(route: string) => void>();
ipcRenderer.on("application:navigate", (_event, route: string) => {
  if (!applicationNavigationListeners.size) pendingApplicationRoute = route;
  else applicationNavigationListeners.forEach((listener) => listener(route));
});

contextBridge.exposeInMainWorld("application", {
  isDev: process.argv.includes("--hightex-dev"),
  restart: () => ipcRenderer.invoke("application:restart"),
  inspectElement: (x: number, y: number) =>
    ipcRenderer.send("editor:inspect-element", x, y),
  setProfileDraftBusy: (busy: boolean) =>
    ipcRenderer.invoke("profile:draft-state", busy),
  editorDocumentId: (() => {
    const argument = process.argv.find((value) =>
      value.startsWith("--hightex-editor-document="),
    );
    return argument
      ? decodeURIComponent(argument.slice("--hightex-editor-document=".length))
      : null;
  })(),
  onNavigate(callback: (route: string) => void) {
    applicationNavigationListeners.add(callback);
    if (pendingApplicationRoute) {
      const route = pendingApplicationRoute;
      pendingApplicationRoute = undefined;
      callback(route);
    }
    return () => applicationNavigationListeners.delete(callback);
  },
});

let progressCallback: ((data: any) => void) | null = null;
let cachedConfigPromise: Promise<any> | null = null;
let cachedConfig: any = null;

// A cold-start deep link may arrive before React mounts OpenFileSlave.
const pendingOpenFiles: string[] = [];
const openFileListeners = new Set<(path: string) => void>();
ipcRenderer.on("file:open", (_event, path: string) => {
  if (!openFileListeners.size) pendingOpenFiles.push(path);
  else openFileListeners.forEach((listener) => listener(path));
});

const loadConfig = async () => {
  if (!cachedConfigPromise) {
    cachedConfigPromise = ipcRenderer.invoke("config:get").then((cfg) => {
      cachedConfig = cfg;
      return cfg;
    });
  }

  return cachedConfigPromise;
};

loadConfig();

contextBridge.exposeInMainWorld("hightex", {
  lecturers: {
    openWebDownload: () => ipcRenderer.invoke("hightex:lecturers:web-download"),
    fetchCloud: () => ipcRenderer.invoke("hightex:lecturers:cloud"),
    list: () => ipcRenderer.invoke("hightex:lecturers:list"),
    save: (input: LecturerDirectoryInput) =>
      ipcRenderer.invoke("hightex:lecturers:save", input),
    remove: (id: string) => ipcRenderer.invoke("hightex:lecturers:remove", id),
    import: (data: unknown, filename?: string) =>
      ipcRenderer.invoke("hightex:lecturers:import", data, filename),
  },
  onboarding: {
    status: () => ipcRenderer.invoke("hightex:onboarding:status"),
    acknowledge: (guides: GuideAcknowledgment[]) =>
      ipcRenderer.invoke("hightex:onboarding:acknowledge", guides),
    acknowledgeProfileSetup: () =>
      ipcRenderer.invoke("hightex:onboarding:profile-acknowledge"),
  },
  startupUpdates: {
    status: () => ipcRenderer.invoke("hightex:startup-updates:status"),
    acknowledge: () =>
      ipcRenderer.invoke("hightex:startup-updates:acknowledge"),
  },
  inbox: {
    page: (query) => ipcRenderer.invoke("inbox:page", query),
    read: (id) => ipcRenderer.invoke("inbox:read", id),
    readAll: (through) => ipcRenderer.invoke("inbox:read-all", through),
    onChange(callback) {
      const listener = () => callback();
      ipcRenderer.on("inbox:changed", listener);
      return () => ipcRenderer.removeListener("inbox:changed", listener);
    },
  } satisfies InboxAPI,
  submission: {
    revisions: {
      list: (input) => ipcRenderer.invoke("hightex:guidance:list", input),
      create: (input) => ipcRenderer.invoke("hightex:guidance:create", input),
      update: (input) => ipcRenderer.invoke("hightex:guidance:update", input),
    },
    preview: (request: string, input: SnapshotPDFInput) =>
      ipcRenderer.invoke("hightex:snapshot:preview", request, input),
    releasePreview: (request: string) =>
      ipcRenderer.invoke("hightex:snapshot:release", request),
    pdf: (request: string) =>
      ipcRenderer.invoke("hightex:snapshot:pdf", request),
    advisor: {
      directory: () => ipcRenderer.invoke("hightex:advisor:directory"),
      history: (input) => ipcRenderer.invoke("hightex:advisor:history", input),
      state: (input) => ipcRenderer.invoke("hightex:advisor:state", input),
      action: (input) => ipcRenderer.invoke("hightex:advisor:action", input),
    },
    context: () => ipcRenderer.invoke("hightex:submission:context"),
    list: () => ipcRenderer.invoke("hightex:submission:list"),
    recipients: (input) =>
      ipcRenderer.invoke("hightex:submission:recipients", input),
    file: (input) => ipcRenderer.invoke("hightex:submission:file", input),
    history: (input) => ipcRenderer.invoke("hightex:submission:history", input),
    detail: (input) => ipcRenderer.invoke("hightex:submission:detail", input),
    workflow: {
      pending: (sessionId) =>
        ipcRenderer.invoke("hightex:submission:pending", sessionId),
      prepare: (input) =>
        ipcRenderer.invoke("hightex:submission:prepare", input),
      submit: (sessionId) =>
        ipcRenderer.invoke("hightex:submission:submit", sessionId),
      reconcile: (sessionId) =>
        ipcRenderer.invoke("hightex:submission:reconcile", sessionId),
      discard: (sessionId) =>
        ipcRenderer.invoke("hightex:submission:discard", sessionId),
    },
  },
  // compile() {},
  document: () => {
    return ipcRenderer.invoke("hightex:document");
  },
  prefetch: () => {
    return ipcRenderer.invoke("hightex:prefetch");
  },

  onPrefetchProgress: (
    cb: (data: { status: string; progress?: number }) => void,
  ) => {
    progressCallback = cb;
    return () => {
      if (progressCallback === cb) progressCallback = null;
    };
  },
  onPdfProgress: (
    cb: (data: {
      status: string;
      progress?: number;
      requestId?: string;
    }) => void,
  ) => {
    const handler = (
      _: any,
      data: { status: string; progress?: number; requestId?: string },
    ) => {
      cb(data);
    };

    ipcRenderer.on("hightex:pdf:progress", handler);
    return () => ipcRenderer.removeListener("hightex:pdf:progress", handler);
  },
  refreshCategories: () => ipcRenderer.invoke("hightex:categories:refresh"),
  categoryFormats: () => ipcRenderer.invoke("hightex:category-format:list"),
  updateCategoryFormat: (categoryId: number, digest: string) =>
    ipcRenderer.invoke("hightex:category-format:update", categoryId, digest),
  latestCategoryFormat: (categoryId: number, previous?: CategoryPackageIdentity) =>
    ipcRenderer.invoke("hightex:category-format:latest", categoryId, previous),
  holdCategoryFormat: (pin?: CategoryPackageIdentity) =>
    ipcRenderer.invoke("hightex:category-format:hold", pin),
  onCategoryFormatChanged(callback: () => void) {
    const listener = () => callback();
    ipcRenderer.on("hightex:category-format:changed", listener);
    return () => ipcRenderer.removeListener("hightex:category-format:changed", listener);
  },
  pendingCategoryFormat: (categoryId: number, previous?: CategoryPackageIdentity) =>
    ipcRenderer.invoke("hightex:category-format:pending", categoryId, previous),
  onCategoriesChanged(callback: () => void) {
    const listener = () => callback();
    ipcRenderer.on("hightex:categories:changed", listener);
    return () =>
      ipcRenderer.removeListener("hightex:categories:changed", listener);
  },
  onCategoryPackageProgress(callback: (progress: CategoryPackageProgress) => void) {
    const listener = (_event: Electron.IpcRendererEvent, progress: CategoryPackageProgress) => callback(progress);
    ipcRenderer.on("hightex:category-package:progress", listener);
    return () => ipcRenderer.removeListener("hightex:category-package:progress", listener);
  },
  categories: async () => {
    return await ipcRenderer.invoke("hightex:categories");
  },
  baselineCategoryFormat: (categoryId: number) =>
    ipcRenderer.invoke("hightex:category-format:baseline", categoryId),
  previewCategoryFormat: (request: string, category: string) =>
    ipcRenderer.invoke("hightex:category-format:preview", request, category),
  categoryPackage: (digest: string, identity: CategoryPackageIdentity) =>
    ipcRenderer.invoke("hightex:category-package", digest, identity),
  serverUrl: (path?: string) => ipcRenderer.invoke("hightex:server-url", path),
  category: async (id: string) => {
    return ipcRenderer.invoke("hightex:category", id);
  },
  profile: async () => {
    return await ipcRenderer.invoke("hightex:profile");
  },
  onOpenFile(cb) {
    openFileListeners.add(cb);
    queueMicrotask(() => {
      if (!openFileListeners.has(cb)) return;
      for (const path of pendingOpenFiles.splice(0)) cb(path);
    });
    return () => {
      openFileListeners.delete(cb);
    };
  },
  readFile: (filePath: string) =>
    ipcRenderer.invoke("hightex:readFile", filePath),
  version() {
    return ipcRenderer.invoke("hightex:version");
  },
  reportError(payload) {
    return ipcRenderer.invoke("hightex:report-error", payload);
  },
  async saveContentError(props) {
    ipcRenderer.invoke("content:error", props);
  },
  snapshot: {
    document(documentId) {
      return ipcRenderer.invoke("snapshots:document", documentId);
    },
    all() {
      return (ipcRenderer.invoke("snapshots") ?? []) as any;
    },
    get(snapId) {
      return ipcRenderer.invoke("snapshot", snapId);
    },
  },
  cloud: {
    academic: {
      locked: (id) => ipcRenderer.invoke("hightex:academic:locked", id),
      load: (input) => ipcRenderer.invoke("hightex:academic:load", input),
    },
    context: () => ipcRenderer.invoke("hightex:document:context"),
    list: (sessionId) =>
      ipcRenderer.invoke("hightex:document:commits", sessionId),
    binding: (sessionId, localId) =>
      ipcRenderer.invoke("hightex:document:binding", sessionId, localId),
    pull: (input) => ipcRenderer.invoke("hightex:document:pull", input),
    accept: (input) => ipcRenderer.invoke("hightex:document:accept", input),
    push: (input) => ipcRenderer.invoke("hightex:document:push", input),
    backup: (sessionId, file) =>
      ipcRenderer.invoke("hightex:document:backup", sessionId, file),
  },
} satisfies Window["hightex"]);
contextBridge.exposeInMainWorld("formPrint", {
  export: (input) => ipcRenderer.invoke("forms:archive:export", input),
  init: (request) => ipcRenderer.invoke(`forms:init:${request}`),
  ready: (request, index) => ipcRenderer.send("forms:ready", request, index),
  error: (request, message) =>
    ipcRenderer.send("forms:error", request, message),
} satisfies FormPrintAPI);
contextBridge.exposeInMainWorld("snapshotPrint", {
  init: (request: string) => ipcRenderer.invoke(`snapshot:pdf:init:${request}`),
  result: (request: string, payload: SnapshotPDFPayload) =>
    ipcRenderer.send("snapshot:pdf:result", request, payload),
  error: (request: string, failure: SnapshotPreviewFailure) =>
    ipcRenderer.send("snapshot:pdf:error", request, failure),
} satisfies SnapshotPrintAPI);
contextBridge.exposeInMainWorld("session", {
  signIn: (email: string, password: string) =>
    ipcRenderer.invoke("session:sign-in", email, password),
  browser: {
    start: () => ipcRenderer.invoke("session:browser:start"),
    status: () => ipcRenderer.invoke("session:browser:status"),
    cancel: () => ipcRenderer.invoke("session:browser:cancel"),
  },
  user: () => {
    return ipcRenderer.invoke("session:user");
  },
  login: (email: string, password: string) => {
    return ipcRenderer.invoke("session:login", email, password);
  },
  logout: () => {
    return ipcRenderer.invoke("session:logout");
  },
  onChange: (cb: (user: User | false) => void) => {
    const handler = (_: any, user: User | false) => {
      cb(user);
    };

    ipcRenderer.on("session:changed", handler);

    return () => {
      ipcRenderer.removeListener("session:changed", handler);
    };
  },
});

ipcRenderer.on("hightex:prefetch:progress", (_event, data) => {
  if (progressCallback) {
    progressCallback(data);
  }
});

contextBridge.exposeInMainWorld("config", {
  get: () => cachedConfig,
  ready: () => loadConfig(),

  set: async (patch: any) => {
    const cfg = await ipcRenderer.invoke("config:set", patch);
    cachedConfig = cfg;
    return cfg;
  },

  reset: async () => {
    const cfg = await ipcRenderer.invoke("config:reset");
    cachedConfig = cfg;
    return cfg;
  },

  key: async (key: string) => {
    return ipcRenderer.invoke("config:key", key);
  },

  onChange: (cb: (c: any) => void) => {
    const handler = (_: any, cfg: any) => {
      cachedConfig = cfg;
      cb(cfg);
    };

    ipcRenderer.on("config:changed", handler);

    return () => ipcRenderer.removeListener("config:changed", handler);
  },
} satisfies Window["config"]);

contextBridge.exposeInMainWorld("dialog", {
  selectFolder: async () => {
    const result = await ipcRenderer.invoke("dialog:select-folder");
    return result as string | undefined;
  },
} satisfies Window["dialog"]);

contextBridge.exposeInMainWorld("updater", {
  check: (manual = true) => ipcRenderer.invoke("updater:check", manual),
  install: () => ipcRenderer.invoke("updater:install"),
  onStatus: (cb) => {
    const handler = (_: any, status: UpdaterStatus) => {
      cb(status);
    };

    ipcRenderer.on("updater:status", handler);
    ipcRenderer
      .invoke("updater:status")
      .then((status: UpdaterStatus | null) => {
        if (status) {
          cb(status);
        }
      })
      .catch(() => undefined);

    return () => ipcRenderer.removeListener("updater:status", handler);
  },
  download: () => ipcRenderer.invoke("updater:download"),
} satisfies Window["updater"]);

contextBridge.exposeInMainWorld("zotero", {
  searchItems: (host: string, port: number, query: string) =>
    ipcRenderer.invoke("zotero:search", host, port, query),
  testConnection: (host: string, port: number) =>
    ipcRenderer.invoke("zotero:test", host, port),
  listItems: (host: string, port: number, limit = 100) =>
    ipcRenderer.invoke("zotero:list", host, port, limit),
  exportBibtex: (host: string, port: number, itemKey: string) =>
    ipcRenderer.invoke("zotero:exportBibtex", host, port, itemKey),
} satisfies Window["zotero"]);

contextBridge.exposeInMainWorld("account", {
  settings: (sessionId: string) =>
    ipcRenderer.invoke("account:settings", sessionId),
  load: () => ipcRenderer.invoke("account:load"),
  update: (input: AccountProfileInput) =>
    ipcRenderer.invoke("account:update", input),
  picture: (sessionId: string) =>
    ipcRenderer.invoke("account:picture", sessionId),
});
contextBridge.exposeInMainWorld("profile", {
  cachedCloud: () => ipcRenderer.invoke("profile:cloud-cache"),
  get: () => {
    return ipcRenderer.invoke("profile:get");
  },
  set(profile) {
    return ipcRenderer.invoke("profile:set", profile);
  },
  reset() {
    return ipcRenderer.invoke("profile:reset");
  },
  picture() {
    return ipcRenderer.invoke("profile:picture");
  },
  setPicture(blob) {
    return ipcRenderer.invoke("profile:picture.set", blob);
  },
  onChange(callback) {
    const listener = () => callback();
    ipcRenderer.on("profile:changed", listener);
    return () => ipcRenderer.removeListener("profile:changed", listener);
  },
} satisfies Window["profile"]);

contextBridge.exposeInMainWorld("sharing", {
  start(payload) {
    return ipcRenderer.invoke("sharing:start", payload);
  },
  info() {
    return ipcRenderer.invoke("sharing:info");
  },
  stop() {
    return ipcRenderer.invoke("sharing:stop");
  },
  html(docId: string) {
    return ipcRenderer.invoke("sharing:html", docId);
  },
  async getSnapshot() {
    return ipcRenderer.invoke("sharing:getSnapshot");
  },
  wifi: {
    async connect(s, p) {
      return await ipcRenderer.invoke("sharing:wifi.connect", s, p);
    },
    async current() {
      return await ipcRenderer.invoke("sharing:wifi.current");
    },
    async scan() {
      return await ipcRenderer.invoke("sharing:wifi");
    },
  },
} satisfies SharingAPI);

contextBridge.exposeInMainWorld("file", {
  async save(fileName: string, file: Uint8Array) {
    return ipcRenderer.invoke("file:save", fileName, file);
  },
  showInFolder(path) {
    return ipcRenderer.invoke("fs:open.in_folder", path);
  },
  openPath(path) {
    return ipcRenderer.invoke("fs:open", path);
  },
  openExternal(url) {
    return ipcRenderer.invoke("fs:external", url);
  },
  openFolder(folderPath) {
    return ipcRenderer.invoke("fs:folder", folderPath);
  },
  async getPath(file) {
    return webUtils.getPathForFile(file);
  },
  async getUserDataPath() {
    return ipcRenderer.invoke("fs:userData");
  },
} satisfies Window["file"]);

contextBridge.exposeInMainWorld("editor", {
  locateSource: () => ipcRenderer.invoke("editor:locate-source"),
  reloadSource: () => ipcRenderer.invoke("editor:reload-source"),
  ready: (buffer: Uint8Array, source?: Uint8Array) =>
    ipcRenderer.invoke("editor:ready", buffer, source),
  onCloseState(callback: (locked: boolean) => void) {
    const listener = (_event: Electron.IpcRendererEvent, locked: boolean) =>
      callback(locked);
    ipcRenderer.on("editor:close-state", listener);
    return () => ipcRenderer.removeListener("editor:close-state", listener);
  },
  onFlush(
    callback: (
      request: string,
      documentId: string,
      archive?: boolean | "save",
    ) => void,
  ) {
    const listener = (
      _event: Electron.IpcRendererEvent,
      request: string,
      documentId: string,
      archive?: boolean | "save",
    ) => callback(request, documentId, archive);
    ipcRenderer.on("editor:flush", listener);
    return () => ipcRenderer.removeListener("editor:flush", listener);
  },
  completeFlush(
    request: string,
    error?: string,
    snapshot?: EditorArchiveSnapshot,
  ) {
    ipcRenderer.send(`editor:flush:result:${request}`, error, snapshot);
  },
  open(documentId: string, file?: string, targetRoute?: string) {
    return ipcRenderer.invoke("editor:open", documentId, file, targetRoute);
  },
  sourceFile(documentId, storedPath) {
    return ipcRenderer.invoke("editor:source-file", documentId, storedPath);
  },
  openProfile() {
    return ipcRenderer.invoke("editor:open-profile");
  },
  openWorkspaceSection(section: "cloud" | "submissions" | "categories" | import("../../shared/application-navigation").ReviewRoute) {
    return ipcRenderer.invoke("editor:open-workspace-section", section);
  },
  has(documentId) {
    return ipcRenderer.invoke("editor:has", documentId);
  },
  flush(documentId) {
    return ipcRenderer.invoke("editor:flush", documentId);
  },
  save(buffer, fileName, mode) {
    return ipcRenderer.invoke("editor:save", buffer, fileName, mode);
  },
} satisfies Window["editor"]);
