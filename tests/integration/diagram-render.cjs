const { app, BrowserWindow, session } = require("electron");
const { mkdtempSync, mkdirSync, writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const root = join(tmpdir(), "hightex-diagrams");
mkdirSync(root, { recursive: true });
const dir = require("node:fs").realpathSync(mkdtempSync(join(root, "render-")));
app.setPath("userData", join(dir, "profile"));

async function run() {
  const { build } = await import("vite");
  writeFileSync(join(dir, "index.html"), '<script type="module" src="./main.js"></script>');
  writeFileSync(join(dir, "main.js"), `
    import { renderDiagram } from "@/editor/diagram/render";
    import { templates } from "@/editor/diagram/source";
    window.check = async () => {
      const original = CanvasRenderingContext2D.prototype.getImageData;
      let expected;
      CanvasRenderingContext2D.prototype.getImageData = function(...args) {
        expected = original.apply(this, args);
        return expected;
      };
      const results = [];
      for (const [name, source] of Object.entries(templates)) {
        const blob = await renderDiagram(source, new AbortController().signal);
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        const actual = original.call(ctx, 0, 0, bitmap.width, bitmap.height);
        if (!actual.data.some(value => value < 128) ||
            actual.data.some((value, i) => value !== expected.data[i])) throw Error(name + " pixel mismatch or blank");
        results.push([name, blob.size, bitmap.width, bitmap.height]);
        bitmap.close();
      }
      return results;
    };
  `);
  await build({ root: dir, configFile: false, base: "./", logLevel: "warn",
    resolve: { alias: { "@": resolve("src") } }, build: { minify: false } });
  const requests = [];
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*","https://*/*"] }, (request, callback) => {
    requests.push(request.url);
    callback({ cancel: true });
  });
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  win.webContents.on("console-message", event => { if (event.level === "error") console.error(event.message); });
  await win.loadFile(join(dir, "dist/index.html"));
  console.log(JSON.stringify(await win.webContents.executeJavaScript("window.check()")));
  if (requests.length) throw Error("External requests during rendering");
}
setTimeout(() => app.exit(2), 45000);
app.whenReady().then(run).then(() => app.exit(0), error => { console.error(error); app.exit(1); });
