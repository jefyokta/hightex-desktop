// node tests/integration/diagram-workspaces.cjs
// Reopen the same isolated profile in a fresh Electron process, offline.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const folder = path.join(require("node:os").tmpdir(), "hightex-diagrams");

if (!process.versions.electron) {
  fs.mkdirSync(folder, { recursive: true });
  const profile = fs.mkdtempSync(path.join(folder, "templates-"));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const phase of ["save", "reopen"]) {
    const result = require("node:child_process").spawnSync(require("electron"),
      [__filename, path.basename(profile), phase], { env, stdio: "inherit", timeout: 25000 });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, phase);
  }
  console.log("PASS offline templates across Electron restarts, documents and workspace origins");
} else {
  const { app, BrowserWindow, protocol } = require("electron");
  const ts = require("typescript");
  const [, , profile, phase] = process.argv;
  assert.match(profile, /^templates-[A-Za-z0-9]+$/);
  app.setPath("userData", path.join(folder, profile));
  protocol.registerSchemesAsPrivileged([{
    scheme: "hightex",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  }]);

  async function run() {
    protocol.handle("hightex", request => {
      const route = new URL(request.url).pathname;
      if (route === "/templates" || route === "/source") {
        const source = fs.readFileSync(path.resolve("src/editor/diagram" + route + ".ts"), "utf8");
        const { outputText } = ts.transpileModule(source, {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
        });
        return new Response(outputText, { headers: { "Content-Type": "text/javascript" } });
      }
      return new Response("<!doctype html><title>Fixture</title>", { headers: { "Content-Type": "text/html" } });
    });
    const win = new BrowserWindow({ show: false });
    const open = async (workspace, document) => {
      await win.loadURL(`hightex://profile.${workspace}/document/${document}`);
      return win.webContents.executeJavaScript('import("/templates").then(m => m.workspaceTemplates.list())');
    };
    const entry = { name: "Test", code: "flowchart TD\n  A --> B" };
    if (phase === "save") {
      assert.deepEqual(await open("one", "a"), []);
      assert.equal(await win.webContents.executeJavaScript(
        `import("/templates").then(m => m.workspaceTemplates.save("Test", ${JSON.stringify(entry.code)}))`), true);
      win.webContents.session.flushStorageData();
    } else {
      assert.deepEqual(await open("one", "b"), [entry]);
      assert.deepEqual(await open("two", "a"), []);
      assert.deepEqual(await open("one", "a"), [entry]);
    }
  }
  app.whenReady().then(run).then(() => app.quit(), error => {
    console.error(error);
    app.exit(1);
  });
}
