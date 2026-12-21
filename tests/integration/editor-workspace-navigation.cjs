// Bounded Electron IPC/navigation fixture; no application or installer build.
// env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/editor-workspace-navigation.cjs
// Real preload, handler, renderer subscriber and BrowserWindows. Application's
// three navigation methods are extracted unchanged; createWindow is a fixture host.
const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const ts = require("typescript");
const root = path.resolve(__dirname, "../..");
const artifacts = fs.mkdtempSync(
  path.join(os.tmpdir(), "hightex-workspace-navigation-"),
);
app.setPath("userData", path.join(artifacts, "electron"));
app.on("window-all-closed", () => {});
let vite, main, editor;
const report = {
  complete: false,
  steps: [],
  errors: [],
  createdRoutes: [],
  runtime: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
    platform: process.platform,
  },
};
app.on("browser-window-created", (_event, window) => {
  window.webContents.on("preload-error", (_event, _file, error) =>
    report.errors.push(error.message),
  );
  window.webContents.on("render-process-gone", (_event, details) =>
    report.errors.push(details.reason),
  );
});
const save = () =>
  fs.writeFileSync(
    path.join(artifacts, "workspace-navigation.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value) => {
  report.steps.push(value);
  save();
};
const transpile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
const evaluate = (source, dependencies) => {
  const exports = {};
  vm.runInNewContext(transpile(source), {
    exports,
    require: (name) => {
      if (!(name in dependencies))
        throw Error("Unexpected fixture dependency: " + name);
      return dependencies[name];
    },
  });
  return exports;
};
const deadline = setTimeout(() => {
  report.failure = "Fixture deadline";
  save();
  app.exit(1);
}, 60000);
const until = async (predicate, label) => {
  const limit = Date.now() + 10000;
  while (!(await predicate())) {
    if (Date.now() >= limit) throw Error("Timed out: " + label);
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
};
app
  .whenReady()
  .then(async () => {
    // The real preload eagerly reads config even though the fixture does not use it.
    ipcMain.handle("config:get", () => ({ language: "en" }));
    const { createServer } = await import("vite");
    const react = (await import("@vitejs/plugin-react")).default;
    const preload = path.join(artifacts, "preload.cjs");
    fs.writeFileSync(
      preload,
      transpile(
        fs.readFileSync(path.join(root, "electron/preload/index.ts"), "utf8"),
      ),
    );
    const navigation = evaluate(
      fs.readFileSync(
        path.join(root, "shared/application-navigation.ts"),
        "utf8",
      ),
      {},
    );
    const source = ts.createSourceFile(
      "application.ts",
      fs.readFileSync(path.join(root, "electron/main/application.ts"), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const application = source.statements.find(
      (statement) =>
        ts.isClassDeclaration(statement) &&
        statement.name?.text === "Application",
    );
    const methods = [
      "openProfile",
      "openWorkspaceSection",
      "openMainRoute",
    ].map((name) => {
      const method = application.members.find(
        (member) => member.name?.getText(source) === name,
      );
      assert.ok(method, "Missing production navigation method: " + name);
      return method.getText(source);
    });
    // The extracted methods reference the same shared route table as production.
    const exports = {};
    vm.runInNewContext(
      transpile("export class NavigationHost { " + methods.join("\n") + " }"),
      { exports, workspaceRoute: navigation.workspaceRoute },
    );
    const host = new exports.NavigationHost();
    const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter,useLocation} from 'react-router-dom';
import {MainWindowNavigation} from '/src/components/application-navigation.tsx';
import {useCloudDocumentSelection} from '/src/hooks/use-cloud-document-selection.ts';
function View(){
 const location=useLocation();
 const {selectedId,setSelectedId,selectDefault}=useCloudDocumentSelection();
 React.useEffect(()=>selectDefault([{id:"other"},{id:"editor-a"}],{other:{serverDocumentId:"current"}},"current"),[selectDefault]);
 window.selectOther=()=>setSelectedId("other");
 return <><MainWindowNavigation/><p id="route">{location.pathname}</p><p id="selected">{selectedId}</p></>
}
window.mountNavigation=()=>createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={[new URLSearchParams(location.search).get('initial')||'/']}><View/></MemoryRouter>);
if(!new URLSearchParams(location.search).has('defer'))window.mountNavigation();`;
    vite = await createServer({
      root,
      configFile: false,
      logLevel: "error",
      cacheDir: path.join(artifacts, "vite-cache"),
      plugins: [
        react(),
        {
          name: "workspace-navigation-fixture",
          resolveId: (id) => (id === "/__navigation.tsx" ? id : undefined),
          load: (id) => (id === "/__navigation.tsx" ? entry : undefined),
          configureServer(server) {
            server.middlewares.use(async (req, res, next) => {
              if (!req.url?.startsWith("/__navigation.html")) return next();
              const html = await server.transformIndexHtml(
                "/__navigation.html",
                '<html><head></head><body><div id="root"></div><script type="module" src="/__navigation.tsx"></script></body></html>',
              );
              res.setHeader("Content-Type", "text/html");
              res.end(html);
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
    const options = {
      width: 760,
      height: 420,
      show: false,
      webPreferences: {
        preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    };
    host.createWindow = async (_options, route) => {
      report.createdRoutes.push(route);
      main = new BrowserWindow(options);
      host.win = main;
      await main.loadURL(
        origin + "/__navigation.html?initial=" + encodeURIComponent(route),
      );
    };
    const { EditorHandler } = evaluate(
      fs.readFileSync(
        path.join(root, "electron/handlers/editor-handler.ts"),
        "utf8",
      ),
      {
        "@main/windows/editor-window": {
          EditorWindow: {
            getFromWindow: (window) => (window === editor ? { document: { id: "editor-a" } } : undefined),
          },
        },
        "@main/utilities/ipc-main": {
          IPCMain: {
            handle: (channel, callback) => ipcMain.handle(channel, callback),
          },
        },
        electron: { BrowserWindow },
        "../workspaces/runtime": { WorkspaceRuntime: { switching: false } },
        "../../shared/application-navigation": navigation,
      },
    );
    EditorHandler.register(host);
    editor = new BrowserWindow(options);
    await editor.loadURL(
      "data:text/html,<html><body>Fixture editor sender</body></html>",
    );
    const open = (section) =>
      editor.webContents.executeJavaScript(
        `window.editor.openWorkspaceSection(${JSON.stringify(section)})`,
      );
    const route = () =>
      main.webContents.executeJavaScript(
        'document.getElementById("route")?.textContent',
      );
    const selected = () => main.webContents.executeJavaScript(
      'document.getElementById("selected")?.textContent',
    );
    await open("cloud");
    await until(
      async () => (await route()) === "/dashboard/projects/cloud",
      "new main window cloud route",
    );
    assert.deepEqual(report.createdRoutes, ["/dashboard/projects/cloud?localDocumentId=editor-a"]);
    await until(async () => (await selected()) === "editor-a", "editor selection on launch");
    await main.webContents.executeJavaScript("window.selectOther()");
    await until(async () => (await selected()) === "other", "explicit choice");
    await open("cloud");
    await until(async () => (await selected()) === "editor-a", "same-page editor selection");
    await main.webContents.executeJavaScript("window.selectOther()");
    assert.ok(main.isVisible());
    step(
      "Real editor preload and handler create/show the main window at the cloud route",
    );
    const first = main.id;
    main.minimize();
    await until(() => main.isMinimized(), "minimized main window");
    await open("submissions");
    await until(
      async () => (await route()) === "/dashboard/submissions",
      "existing main window submission route",
    );
    await until(async () => (await selected()) === "editor-a", "submission editor selection");
    await until(() => !main.isMinimized(), "restored main window");
    assert.equal(main.id, first);
    assert.ok(main.isVisible());
    step(
      "Existing minimized main window is reused/restored and the real renderer subscriber navigates to submissions",
    );
    await assert.rejects(
      open("https://untrusted.test/"),
      /Invalid workspace section/,
    );
    await assert.rejects(
      main.webContents.executeJavaScript(
        'window.editor.openWorkspaceSection("cloud")',
      ),
      /editor window/,
    );
    assert.equal(await route(), "/dashboard/submissions");
    step("Arbitrary targets and non-editor IPC senders are rejected");
    await main.loadURL(origin + "/__navigation.html?defer=1");
    await until(
      () =>
        main.webContents.executeJavaScript(
          'typeof window.mountNavigation === "function"',
        ),
      "deferred mount entry",
    );
    await open("cloud");
    await main.webContents.executeJavaScript("window.mountNavigation()");
    await until(
      async () => (await route()) === "/dashboard/projects/cloud",
      "queued preload route",
    );
    step("Preload retains a route delivered before the renderer subscribes");
    await host.openProfile();
    await until(
      async () => (await route()) === "/profile",
      "profile route unchanged",
    );
    main.destroy();
    await open("submissions");
    await until(
      async () => (await route()) === "/dashboard/submissions",
      "recreated main window",
    );
    assert.deepEqual(report.createdRoutes, [
      "/dashboard/projects/cloud?localDocumentId=editor-a",
      "/dashboard/submissions?localDocumentId=editor-a",
    ]);
    step(
      "Profile navigation remains supported and a destroyed main window is recreated for submissions",
    );
    assert.deepEqual(report.errors, []);
    report.complete = true;
    save();
    console.log("PASS Electron workspace navigation; artifacts:", artifacts);
  })
  .catch((error) => {
    report.failure = error.message;
    save();
    console.error(
      "FAIL Electron navigation:",
      error.message,
      "Artifacts:",
      artifacts,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    clearTimeout(deadline);
    editor?.destroy();
    if (main && !main.isDestroyed()) main.destroy();
    await vite?.close();
    app.exit(process.exitCode || 0);
  });
