import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import * as importer from "@hightex/importer";
import { zipSync, strToU8 } from "fflate";
import { guideDestination } from "../shared/application-navigation";
import { loadIPCModule } from "./helpers/load-source";

function loadSource<T>(
  file: string,
  modules: Record<string, unknown>,
  extra = {},
): T {
  const ipc = loadIPCModule(extra);
  if (file === "../src/slaves/open-file.tsx") {
    modules["@/workspaces/editor/archives"] = loadSource(
      "../src/workspaces/editor/archives.ts", {}, extra,
    );
  }
  const sandbox = {
    exports: {} as T,
    require: (name: string) =>
      name === "@/hooks/use-ipc" ? ipc : modules[name],
    URL,
    Response,
    Uint8Array,
    File,
    AbortSignal,
    queueMicrotask,
    ...extra,
  };
  vm.runInNewContext(
    ts.transpileModule(
      readFileSync(new URL(file, import.meta.url), "utf8").replace(
        /import\.meta\.url/g,
        JSON.stringify(new URL(file, import.meta.url).href),
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
          esModuleInterop: true,
        },
      },
    ).outputText,
    sandbox,
  );
  return sandbox.exports;
}

const archive = zipSync({
  "manifest.json": strToU8(
    JSON.stringify({
      schema_version: 2,
      format: "json",
      document: {
        id: "linked-document",
        title: { id: "Linked document", en: "" },
      },
    }),
  ),
});

function routerFixture(
  request: (url: URL) => Promise<Response> = async () => new Response(archive),
) {
  const files = new Map<string, Uint8Array>();
  const opened: string[] = [];
  const requested: string[] = [];
  const { Router } = loadSource<
    typeof import("../electron/server/application-hosts/contract")
  >("../electron/server/application-hosts/contract.ts", {});
  const application = {
    openDocumentFile: async (file: string) => {
      opened.push(file);
    },
  };
  const { DocumentRouter } = loadSource<
    typeof import("../electron/server/application-hosts/document")
  >(
    "../electron/server/application-hosts/document.ts",
    {
      electron: { app: { getPath: () => "/user-data" } },
      "node:crypto": { randomUUID: () => "download-id" },
      "node:fs/promises": {
        mkdir: async () => {},
        writeFile: async (file: string, bytes: Uint8Array) => {
          files.set(file, bytes);
        },
        rm: async (file: string) => {
          files.delete(file);
        },
      },
      "node:path": path,
      "@hightex/importer": importer,
      "@main/main/application": { Application: { instance: application } },
      "@main/service/logger-service": { LoggerService: { write: () => {} } },
      "./contract": { Router },
    },
    {
      fetch: async (url: URL) => {
        requested.push(url.href);
        return request(url);
      },
    },
  );
  return {
    router: new DocumentRouter(),
    files,
    opened,
    requested,
    application,
  };
}

const deepLink = (source: string) =>
  new URL(`hightex://document?url=${encodeURIComponent(source)}`);

test.each([
  "",
  "file:///tmp/doc.hightex",
  "javascript:alert(1)",
  "ftp://example.com/doc.hightex",
  "https://user:secret@example.com/doc.hightex",
  "https://",
])("invalid document URL %s cannot download or open a file", async (source) => {
  const f = routerFixture();
  expect((await f.router.handle(deepLink(source))).status).toBe(400);
  expect(f.requested).toEqual([]);
  expect(f.opened).toEqual([]);
});

test("unknown document paths do not download", async () => {
  const f = routerFixture();
  expect(
    (
      await f.router.handle(
        new URL("hightex://document/unknown?url=example.com"),
      )
    ).status,
  ).toBe(404);
  expect(f.requested).toEqual([]);
});

test("preload buffers a cold-start file until the renderer subscribes, including React remount", async () => {
  const ipc = Object.assign(new EventEmitter(), {
    invoke: async () => undefined,
  });
  const apis: Record<string, unknown> = {};
  loadSource(
    "../electron/preload/index.ts",
    {
      electron: {
        ipcRenderer: ipc,
        contextBridge: {
          exposeInMainWorld: (name: string, api: unknown) => {
            apis[name] = api;
          },
        },
      },
    },
    { process: { argv: [] } },
  );
  const hightex = apis.hightex as Window["hightex"];
  ipc.emit("file:open", {}, "/downloads/startup.hightex");
  const received: string[] = [];
  const off = hightex.onOpenFile((file: string) => {
    received.push(`obsolete:${file}`);
  });
  off();
  const stop = hightex.onOpenFile((file: string) => {
    received.push(file);
  });
  await Promise.resolve();
  expect(received).toEqual(["/downloads/startup.hightex"]);
  ipc.emit("file:open", {}, "/downloads/running.hightex");
  expect(received).toHaveLength(2);
  stop();
  ipc.emit("file:open", {}, "/downloads/remount.hightex");
  hightex.onOpenFile((file: string) => {
    received.push(file);
  });
  await Promise.resolve();
  expect(received).toEqual([
    "/downloads/startup.hightex",
    "/downloads/running.hightex",
    "/downloads/remount.hightex",
  ]);
});

test("second-instance deep links wait for core services, even after Electron is ready", async () => {
  const handled: string[] = [];
  const { FileOpenManager } = loadSource<
    typeof import("../electron/managers/file-open-manager")
  >(
    "../electron/managers/file-open-manager.ts",
    {
      "../service/deep-link-service": {
        DeepLinkService: class {
          constructor(private url: string) {}
          static isDeepLink(args: string[]) {
            const url = args.find((arg) => arg.startsWith("hightex://"));
            return url ? new this(url) : undefined;
          }
          toString() {
            return this.url;
          }
          async handle() {
            handled.push(this.url);
          }
        },
      },
    },
    { process: { argv: [] } },
  );
  const app = Object.assign(new EventEmitter(), {
    requestSingleInstanceLock: () => true,
    isReady: () => true,
  });
  const manager = new FileOpenManager(() => {});
  manager.bootstrap(app as unknown as Electron.App);
  app.emit("second-instance", {}, [
    "hightex://document?url=example.com/doc.hightex",
  ]);
  expect(handled).toEqual([]);
  manager.flush();
  expect(handled).toHaveLength(1);
  app.emit("second-instance", {}, [
    "hightex://document?url=example.com/other.hightex",
  ]);
  expect(handled).toHaveLength(2);
});

test("renderer opens an existing file directly without an import choice", async () => {
  let receive!: (path: string) => Promise<void>;
  const opened: string[] = [];
  const { OpenFileSlave } = loadSource<
    typeof import("../src/slaves/open-file")
  >(
    "../src/slaves/open-file.tsx",
    {
      react: { useEffect: (setup: () => void) => setup() },
      "@/utils/import-v2": {
        HighTexImporter: {
          create: async (_file: File, path: string) => ({
            open: async () => {
              opened.push(path);
            },
          }),
        },
      },
      "@/utils/lang": { t: (key: string) => key },
      sonner: {
        toast: { loading: () => "toast", error: () => {}, dismiss: () => {} },
      },
    },
    {
      navigator: { onLine: true },
      window: {
        workspaces: {
          state: async () => ({
            activeId: "local",
            profiles: [{ id: "local", type: "local" }],
          }),
        },
        hightex: {
          onOpenFile: (cb: typeof receive) => {
            receive = cb;
            return () => {};
          },
          readFile: async () => archive,
        },
      },
    },
  );
  OpenFileSlave();
  await receive("/doc.hightex");
  expect(opened).toEqual(["/doc.hightex"]);
});

test("source file resolution stays bound to the editor and prefers its explicit path", () => {
  const frame = { routingId: 1, processId: 1 };
  const event = { sender: { mainFrame: frame }, senderFrame: frame };
  const state = {
    document: { id: "doc", filePath: undefined as string | undefined },
  };
  let sourceFile!: (
    input: typeof event,
    id: string,
    path?: string,
  ) => string | undefined;
  const { EditorHandler } = loadSource<
    typeof import("../electron/handlers/editor-handler")
  >("../electron/handlers/editor-handler.ts", {
    "./writing-handler": { registerWriting: () => {} },
    "@main/windows/editor-window": {
      EditorWindow: { getFromWindow: () => state },
    },
    "@main/utilities/ipc-main": {
      IPCMain: {
        handle: (name: string, handler: typeof sourceFile) => {
          if (name === "editor:source-file") sourceFile = handler;
        },
      },
    },
    electron: { BrowserWindow: { fromWebContents: () => ({}) } },
    "../workspaces/runtime": { WorkspaceRuntime: {} },
  });
  EditorHandler.register({} as Parameters<typeof EditorHandler.register>[0]);
  expect(sourceFile(event, "doc", "/stored.hightex")).toBe("/stored.hightex");
  state.document.filePath = "/opened.hightex";
  expect(sourceFile(event, "doc", "/stored.hightex")).toBe("/opened.hightex");
  expect(() => sourceFile(event, "other", "/other.hightex")).toThrow(
    "forbidden",
  );
  expect(() =>
    sourceFile({ ...event, senderFrame: { ...frame, routingId: 2 } }, "doc"),
  ).toThrow("forbidden");
});

test("a startup document deep link is never also treated as a local .hightex path", () => {
  const link = "hightex://document?url=https%3A%2F%2Fexample.com%2Fdoc.hightex";
  const opened: string[] = [];
  let handled = 0;
  const { FileOpenManager } = loadSource<
    typeof import("../electron/managers/file-open-manager")
  >(
    "../electron/managers/file-open-manager.ts",
    {
      "../service/deep-link-service": {
        DeepLinkService: class {
          static isDeepLink() {
            return new this();
          }
          toString() {
            return link;
          }
          async handle() {
            handled++;
          }
        },
      },
    },
    { process: { argv: ["hightex", link] } },
  );
  const manager = new FileOpenManager((file) => {
    opened.push(file);
  });
  manager.flush();
  expect(handled).toBe(1);
  expect(opened).toEqual([]);
});

function loadApplication(runtime: object = {}) {
  return loadSource<
    typeof import("../electron/main/application")
  >("../electron/main/application.ts", {
    "node:path": path,
    "node:url": { fileURLToPath },
    "../workspaces/runtime": { WorkspaceRuntime: runtime },
    "../../shared/application-navigation": { guideDestination },
    "../updater/facade": { UpdaterFacade: class {} },
    "electron-store": class {
      get() {
        return [];
      }
    },
    "../service/external-reference-inbox": { ExternalReferenceInbox: class {} },
    "../server/reference-connector-server": {
      ReferenceConnectorServer: class {},
    },
  }).Application;
}

test("guide links respect workspace selection, migration and pending workspace switches", async () => {
  const runtime = { profile: null as object | null, switching: false, migrating: false };
  const Application = loadApplication(runtime);
  const app = new Application();
  const routes: string[] = [];
  const main = app as unknown as {
    handleDeepLink: (link: string) => Promise<void>;
    openMainRoute: (route: string) => Promise<void>;
  };
  main.openMainRoute = async (route) => { routes.push(route); };
  const link = "hightex://open/dashboard/forms";
  await main.handleDeepLink(link);
  expect(routes).toEqual(["/workspaces"]);
  runtime.profile = {};
  runtime.migrating = true;
  await main.handleDeepLink(link);
  runtime.migrating = false;
  await main.handleDeepLink(link + "?file=some-file");
  runtime.switching = true;
  await main.handleDeepLink(link);
  expect(routes).toEqual(["/workspaces"]);
  runtime.switching = false;
  await app.resumePendingOpens();
  expect(routes).toEqual(["/workspaces", "/dashboard/forms"]);
});

test("opening documents recreates a closed main window once and waits for its preload", async () => {
  const Application = loadApplication();
  const calls: string[] = [];
  const window = {
    isDestroyed: () => false,
    isMinimized: () => true,
    restore: () => {
      calls.push("restore");
    },
    show: () => {
      calls.push("show");
    },
    focus: () => {
      calls.push("focus");
    },
    webContents: {
      send: (channel: string, file: string) => {
        calls.push(`${channel}:${file}`);
      },
    },
  };
  const application = new Application();
  const state = application as unknown as {
    win: typeof window | null;
    createWindow: () => Promise<void>;
  };
  let loaded!: () => void;
  let created = 0;
  state.createWindow = async () => {
    created++;
    state.win = window;
    await new Promise<void>((resolve) => {
      loaded = resolve;
    });
  };
  const first = application.openDocumentFile("/first.hightex");
  const second = application.openDocumentFile("/second.hightex");
  expect(created).toBe(1);
  expect(calls).toEqual([]);
  loaded();
  await Promise.all([first, second]);
  expect(calls.filter((call) => call.startsWith("file:open:"))).toEqual([
    "file:open:/first.hightex",
    "file:open:/second.hightex",
  ]);
  expect(calls.filter((call) => call === "restore")).toHaveLength(2);
});
