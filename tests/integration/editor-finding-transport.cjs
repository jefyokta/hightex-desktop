// Actual preload, IPC wrapper/handler, EditorWindow and extracted App router.
// Screen/layout and Application startup are fixture hosts; no app build or database.
const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");
const crypto = require("node:crypto");
const ts = require("typescript");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../..");
const artifacts = fs.mkdtempSync(
  path.join(os.tmpdir(), "hightex-finding-transport-"),
);
app.setPath("userData", path.join(artifacts, "electron"));
app.disableHardwareAcceleration();
app.on("window-all-closed", () => {});
let vite, sender, receiver, releaseLoading;
const report = {
  complete: false,
  checks: [],
  errors: [],
  failure: undefined,
  runtime: {
    electron: process.versions.electron,
    node: process.versions.node,
    platform: process.platform,
  },
};
const save = () =>
  fs.writeFileSync(
    path.join(artifacts, "finding-transport.json"),
    JSON.stringify(report, null, 2),
  );
const check = (value) => {
  report.checks.push(value);
  save();
};
const transpile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
const load = (relative, dependencies) => {
  const exports = {};
  vm.runInNewContext(
    transpile(fs.readFileSync(path.join(root, relative), "utf8")),
    {
      exports,
      process,
      setTimeout,
      clearTimeout,
      URL,
      URLSearchParams,
      require: (name) => {
        if (!(name in dependencies))
          throw Error("Unexpected fixture import: " + name);
        return dependencies[name];
      },
    },
  );
  return exports;
};
const until = async (predicate, label) => {
  const deadline = Date.now() + 10000;
  while (!(await predicate())) {
    if (Date.now() > deadline) throw Error("Timed out: " + label);
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
};
const timeout = setTimeout(() => {
  report.failure = "Fixture deadline";
  save();
  app.exit(1);
}, 60000);
app.on("browser-window-created", (_event, window) => {
  window.webContents.on("preload-error", (_event, _file, error) =>
    report.errors.push(error.message),
  );
  window.webContents.on("render-process-gone", (_event, details) =>
    report.errors.push(details.reason),
  );
});
app
  .whenReady()
  .then(async () => {
    const { createServer } = await import("vite");
    const react = (await import("@vitejs/plugin-react")).default;
    const source = ts.createSourceFile(
      "App.tsx",
      fs.readFileSync(path.join(root, "src/App.tsx"), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const router = source.statements.find(
      (statement) =>
        ts.isFunctionDeclaration(statement) &&
        statement.name?.text === "EditorWindowRoutes",
    );
    assert.ok(router, "Missing actual editor router");
    const entry = `import React,{useEffect,useLayoutEffect,useRef}from'react';import{createRoot}from'react-dom/client';
import{BrowserRouter,Routes,Route,Outlet,useNavigate,useLocation}from'react-router-dom';import{useIPC}from'/src/hooks/use-ipc.ts';
import{editorTargetRoute,isEditorDocumentPath}from'/src/workspaces/editor-navigation.ts';
function MainLayout(){return <Outlet/>}function EditorLayout(){return <Outlet/>}function Editor(){const value=useLocation();return <p id="route">{value.pathname+value.search}</p>}
${router.getText(source)}
window.mountEditor=()=>createRoot(document.getElementById('root')).render(<BrowserRouter><EditorWindowRoutes documentId={application.editorDocumentId}/></BrowserRouter>);
if(!new URLSearchParams(location.search).get('request')?.startsWith('defer'))window.mountEditor();`;
    vite = await createServer({
      root,
      configFile: false,
      optimizeDeps: { entries: [] },
      cacheDir: path.join(artifacts, "vite"),
      logLevel: "error",
      plugins: [
        react(),
        {
          name: "finding-transport-fixture",
          resolveId: (id) =>
            id === "/__finding-transport.tsx" ? id : undefined,
          load: (id) => (id === "/__finding-transport.tsx" ? entry : undefined),
          configureServer(server) {
            server.middlewares.use(async (req, res, next) => {
              if (!req.url?.startsWith("/document/")) return next();
              if (
                new URL(req.url, "http://fixture.test").searchParams.get(
                  "request",
                ) === "hold-main"
              )
                await new Promise((resolve) => {
                  releaseLoading = resolve;
                });
              res.setHeader("Content-Type", "text/html");
              res.end(
                await server.transformIndexHtml(
                  "/",
                  '<html><body><div id="root"></div><script type="module" src="/__finding-transport.tsx"></script></body></html>',
                ),
              );
            });
          },
        },
      ],
      resolve: {
        alias: { "@": path.join(root, "src") },
        dedupe: ["react", "react-dom"],
      },
      server: { host: "127.0.0.1", port: 0 },
    });
    await vite.listen();
    const origin = "http://127.0.0.1:" + vite.httpServer.address().port;
    const preload = path.join(artifacts, "preload.cjs");
    fs.writeFileSync(
      preload,
      transpile(
        fs.readFileSync(path.join(root, "electron/preload/index.ts"), "utf8"),
      ),
    );
    const navigation = load("src/workspaces/editor-navigation.ts", {});
    const runtime = { switching: false };
    const { IPCMain } = load("electron/utilities/ipc-main.ts", {
      electron: { ipcMain },
      "@main/exception/interface/handled": { Handled: class extends Error {} },
      "../workspaces/runtime": { WorkspaceRuntime: runtime },
      "../workspaces/identity": {},
    });
    IPCMain.handle("config:get", () => ({ language: "en" }));
    const application = {
      isDev: false,
      instance: {
        preloadEntry: preload,
        resolveRendererUrl: (route = "/") =>
          origin + "/" + route.replace(/^\//, ""),
      },
    };
    const { EditorWindow } = load("electron/windows/editor-window.ts", {
      electron: { BrowserWindow, ipcMain, dialog },
      "node:crypto": crypto,
      fs,
      "./../main/application": { Application: application },
      "../utilities/archive-fingerprint": {},
      "../utilities/editor-close-guard": load(
        "electron/utilities/editor-close-guard.ts",
        {},
      ),
      "../service/config-service": {},
      "../service/logger-service": {
        LoggerService: { write: (error) => report.errors.push(String(error)) },
      },
      "../../src/locales/en.json": {},
      "../../src/locales/id.json": {},
      "../../src/workspaces/editor-navigation": navigation,
      "@hightex/importer": {},
      "../service/document-file-service": {},
    });
    const { EditorHandler } = load("electron/handlers/editor-handler.ts", {
      "@main/windows/editor-window": { EditorWindow },
      "@main/utilities/ipc-main": { IPCMain },
      electron: { BrowserWindow },
      "../workspaces/runtime": { WorkspaceRuntime: runtime },
      "../../shared/application-navigation": load(
        "shared/application-navigation.ts",
        {},
      ),
    });
    EditorHandler.register({});
    sender = new BrowserWindow({
      show: false,
      webPreferences: { preload, contextIsolation: true, sandbox: false },
    });
    await sender.loadURL(
      "data:text/html,<html><body>Finding caller fixture</body></html>",
    );
    const route = (chapter, request) =>
      `/document/fixture/${chapter}?${new URLSearchParams({ diagnostic: "scanner:diagnostic:{}", request })}`;
    const open = (target) =>
      sender.webContents.executeJavaScript(
        `window.editor.open('fixture',undefined,${JSON.stringify(target)})`,
      );
    const current = () =>
      receiver.webContents.executeJavaScript(
        `document.getElementById('route')?.textContent`,
      );
    await open(route("2", "first"));
    receiver = EditorWindow.get("fixture");
    assert.ok(receiver);
    await until(
      async () => (await current()) === route("2", "first"),
      "initial chapter/query",
    );
    assert.equal(
      await receiver.webContents.executeJavaScript(
        "application.editorDocumentId",
      ),
      "fixture",
    );
    check(
      "Actual preload/IPC wrapper/handler and EditorWindow create the document window at the requested chapter/query using the actual App router",
    );
    const first = receiver.id;
    receiver.minimize();
    await until(() => receiver.isMinimized(), "minimized editor");
    await open(route("1", "second"));
    await until(
      async () => (await current()) === route("1", "second"),
      "reused route",
    );
    await until(() => !receiver.isMinimized(), "restored editor");
    assert.equal(EditorWindow.get("fixture").id, first);
    await sender.webContents.executeJavaScript(`window.editor.open('fixture')`);
    assert.equal(await current(), route("1", "second"));
    check(
      "The existing minimized editor is reused/restored, while an ordinary open without target preserves its current route",
    );
    for (const target of [
      "/document/other/1",
      "https://outside.test/document/fixture/1",
      "/document/fixture/1/snapshot",
    ])
      await assert.rejects(open(target), /Invalid editor target/);
    receiver.webContents.send("application:navigate", "/document/other/1");
    await receiver.webContents.executeJavaScript(
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
    );
    assert.equal(await current(), route("1", "second"));
    check(
      "Main rejects foreign/external/snapshot targets and the actual renderer subscriber independently ignores a foreign document route",
    );
    await receiver.loadURL(origin + route("1", "defer-mount"));
    await until(
      () =>
        receiver.webContents.executeJavaScript(
          'typeof window.mountEditor==="function"',
        ),
      "deferred subscriber",
    );
    await open(route("2", "queued"));
    await receiver.webContents.executeJavaScript("window.mountEditor()");
    await until(
      async () => (await current()) === route("2", "queued"),
      "queued preload navigation",
    );
    check(
      "Preload retains a finding delivered before the App router subscribes and applies it when the subscriber mounts",
    );
    receiver.destroy();
    await open(route("2", "recreated"));
    receiver = EditorWindow.get("fixture");
    assert.notEqual(receiver.id, first);
    await until(
      async () => (await current()) === route("2", "recreated"),
      "recreated editor",
    );
    assert.deepEqual(report.errors, []);
    check(
      "A destroyed editor is recreated at the requested finding without preload or renderer-process failures",
    );
    receiver.destroy();
    const opening = open(route("1", "hold-main"));
    await until(
      () => typeof releaseLoading === "function",
      "held initial document load",
    );
    receiver = EditorWindow.get("fixture");
    await open(route("2", "during-load"));
    releaseLoading();
    await opening;
    await until(
      async () => (await current()) === route("2", "during-load"),
      "latest finding sent before preload exists",
    );
    check(
      "The latest finding received during initial window loading is delivered after preload becomes ready",
    );
    report.complete = true;
    save();
    console.log("PASS finding transport; artifacts:", artifacts);
  })
  .catch((error) => {
    report.failure = error.message;
    save();
    console.error(
      "FAIL finding transport:",
      error.message,
      "Artifacts:",
      artifacts,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    clearTimeout(timeout);
    sender?.destroy();
    if (receiver && !receiver.isDestroyed()) receiver.destroy();
    await vite?.close();
    app.exit(process.exitCode || 0);
  });
