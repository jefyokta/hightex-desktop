// env -u ELECTRON_RUN_AS_NODE HIGHTEX_CATEGORY_WINDOWS=1 ./node_modules/.bin/electron tests/integration/editor-pagination.cjs
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const { createServer } = require("node:http");
const path = require("node:path");
const { setTimeout: pause } = require("node:timers/promises");
const { BrowserWindow } = require("electron");
const esbuild = require("esbuild");
const { categoryFixture } = require("../helpers/category-archive.cjs");

function release(resourceVersion) {
  const bytes = Buffer.from(categoryFixture(1, resourceVersion));
  const digest = createHash("sha256").update(bytes).digest("hex");
  return { bytes, metadata: { categoryId: 1, resourceVersion, digest, size: bytes.length } };
}

async function until(label, check) {
  const deadline = Date.now() + 25000;
  while (!await check()) {
    if (Date.now() > deadline) throw Error("Timed out: " + label);
    await pause(50);
  }
}

async function prepareIPC(root, artifacts) {
  const entry = path.join(artifacts, "category-main.mjs");
  fs.symlinkSync(path.join(root, "node_modules"), path.join(artifacts, "node_modules"), "dir");
  await esbuild.build({
    stdin: {
      contents: `
        export { CategoryFormatHandlers } from "./electron/handlers/category-format-handlers";
        export { CategoryFormatService } from "./electron/service/category-format-service";
      `,
      resolveDir: root,
    },
    bundle: true,
    format: "esm",
    platform: "node",
    external: ["electron", "better-sqlite3", "electron-store", "dotenv/config"],
    banner: { js: 'import { createRequire as fixtureRequire } from "node:module"; const require = fixtureRequire(import.meta.url);' },
    alias: { "@": path.join(root, "src"), "@main": path.join(root, "electron") },
    outfile: entry,
  });
  const { CategoryFormatHandlers, CategoryFormatService } = await import(require("node:url").pathToFileURL(entry).href);
  CategoryFormatHandlers.register();

  // Use the production methods verbatim alongside the renderer fixture's other APIs.
  const source = fs.readFileSync(path.join(root, "electron/preload/index.ts"), "utf8");
  const start = source.indexOf("  updateCategoryFormat:");
  const end = source.indexOf("  serverUrl:", start);
  assert.ok(start > 0 && end > start);
  const preload = path.join(artifacts, "category-preload.cjs");
  const bridge = `const {contextBridge,ipcRenderer}=require("electron");
    contextBridge.exposeInMainWorld("categoryIPC", {${source.slice(start, end)}});`;
  fs.writeFileSync(preload, esbuild.transformSync(bridge, { loader: "ts" }).code);
  return { preload, catalog: CategoryFormatService.instanceCatalog };
}

exports.run = async ({ root, artifacts, url }) => {
  const old = release("1.0.0");
  const next = release("1.1.0");
  let current = old;
  const server = createServer((req, res) => {
    if (req.url === "/api/category-formats") {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ updatePolicy: "latest", data: [current.metadata] }));
    }
    if (req.url === "/api/category-formats/1/" + current.metadata.digest) {
      res.setHeader("content-type", "application/x-hightex");
      return res.end(current.bytes);
    }
    res.writeHead(404).end();
  });
  const windows = [];
  const file = ({ metadata }) => path.join(artifacts, "category-packages", metadata.digest + ".hxc");
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    process.env.LOCAL_SERVER = "http://127.0.0.1:" + server.address().port;
    process.env.HIGHTEX_MODE = "development";
    const { preload, catalog } = await prepareIPC(root, artifacts);
    assert.equal(catalog.endpoint.origin, process.env.LOCAL_SERVER);
    await catalog.check();

    async function open(name) {
      const win = new BrowserWindow({
        show: false, width: 1100, height: 950,
        webPreferences: { preload, partition: name, backgroundThrottling: false },
      });
      windows.push(win);
      const id = win.webContents.id;
      const run = code => win.webContents.executeJavaScript(`(async()=>{${code}})()`);
      const wait = condition => until(name + " " + condition, () => run("return Boolean(" + condition + ")"));
      const click = async label => {
        const button = `[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(label)})`;
        await wait(button);
        await run(button + ".click()");
      };
      await win.loadURL(url);
      await wait("window.ready && window.editor");
      await run(`
        await waitSaved();
        window.editor.sourceFile=async()=>undefined;
        window.application={isDev:false};
        Object.assign(window.hightex,window.categoryIPC);
        window.mountApplication('/document/fixture/1');
      `);
      await wait("window.applicationEditor?.isEditable && applicationChapter()==='fixture.1'");
      assert.equal(catalog.categoryFor(id), 1);
      assert.equal(await run("return (await db.documents.get('fixture')).categoryFormat.digest"), old.metadata.digest);
      return { win, id, run, wait, click };
    }

    const first = await open("defer");
    const second = await open("reload");
    current = next;
    await catalog.check();
    await first.click("Later");
    await second.run("applicationEditor.commands.insertContent('RELOAD_MARKER ')");
    await second.click("Save draft and reload");
    await second.wait(`applicationEditor?.isEditable && (await db.documents.get('fixture')).categoryFormat.digest==='${next.metadata.digest}'`);
    assert.match(await second.run("return applicationEditor.getText()"), /RELOAD_MARKER/);
    assert.deepEqual(fs.readFileSync(file(next)), next.bytes);
    assert.deepEqual(fs.readFileSync(file(old)), old.bytes);
    await first.run("navigate('/document/fixture/2')");
    await first.wait("applicationEditor?.isEditable && applicationChapter()==='fixture.2'");
    assert.equal(await first.run("return (await db.documents.get('fixture')).categoryFormat.digest"), old.metadata.digest);
    assert.deepEqual(await first.run("return errors"), []);
    assert.deepEqual(await second.run("return errors"), []);
    first.win.destroy();
    await until("last old editor released", () => !fs.existsSync(file(old)));
    assert.equal(catalog.categoryFor(first.id), undefined);
    assert.equal(catalog.categoryFor(second.id), 1);
    assert.deepEqual(fs.readFileSync(file(next)), next.bytes);
    second.win.destroy();
    assert.deepEqual(fs.readdirSync(path.dirname(file(next))), [path.basename(file(next))]);
    console.log("PASS two editors, real category IPC, deferred navigation, reload and package cleanup:", artifacts);
  } finally {
    for (const win of windows) if (!win.isDestroyed()) win.destroy();
    server.closeAllConnections();
    server.close();
  }
};
