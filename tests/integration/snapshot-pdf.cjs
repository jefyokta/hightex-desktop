// Actual PDF service and renderer, isolated Electron profile; no real account/data.
const electron = require("electron");
const { app, ipcMain, BrowserWindow } = electron;
const { mkdtempSync, writeFileSync, readFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const { createServer } = require("node:http");
const ts = require("typescript"),
  { zipSync, strToU8 } = require("fflate"),
  { PDFDocument } = require("pdf-lib");
const profile = mkdtempSync(path.join(os.tmpdir(), "hightex-snapshot-pdf-"));
// Poppler bbox coordinates use the page's top-left origin, like getBoundingClientRect.
const pdfAnchor = (file, words) => {
  const pages = [...execFileSync("pdftotext", ["-bbox", file, "-"], { encoding: "utf8" })
    .matchAll(/<page[^>]*>([\s\S]*?)<\/page>/g)]
    .map((page) => [...page[1].matchAll(
      /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g,
    )].map(([, xMin, yMin, xMax, yMax, text]) => ({
      xMin: +xMin, yMin: +yMin, xMax: +xMax, yMax: +yMax,
      text: text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"),
    })));
  const wanted = words.map((word) => word.toLowerCase());
  for (const [index, list] of pages.entries()) {
    for (let start = 0; start <= list.length - wanted.length; start++) {
      if (!wanted.every((word, offset) => list[start + offset].text.toLowerCase() === word)) continue;
      const found = list.slice(start, start + wanted.length);
      return {
        page: index + 1,
        xMin: Math.min(...found.map((word) => word.xMin)),
        yMin: Math.min(...found.map((word) => word.yMin)),
        xMax: Math.max(...found.map((word) => word.xMax)),
        yMax: Math.max(...found.map((word) => word.yMax)),
      };
    }
  }
};
app.setPath("userData", profile);
app.commandLine.appendSwitch("disable-blink-features", "LayoutNGPrinting");
app.commandLine.appendSwitch("disable-gpu");
app.on("window-all-closed", () => {});
app.on("browser-window-created", (_, win) => {
  win.webContents.on("did-finish-load", () =>
    console.log("PDF print route loaded"),
  );
  const print = win.webContents.printToPDF.bind(win.webContents);
  win.webContents.printToPDF = async (options) => {
    console.log("Printing native PDF");
    const bytes = await print(options);
    console.log("Native PDF bytes", bytes.length);
    return bytes;
  };

  win.webContents.on("console-message", (event) => {
    if (event.level === "error") console.error(event.message);
  });
  win.webContents.on("render-process-gone", (_, details) =>
    console.error("PDF renderer exited", details.reason),
  );
});
let vite, server, category;
const preload = path.join(profile, "preload.cjs");
writeFileSync(
  preload,
  `const { contextBridge, ipcRenderer } = require("electron");
  contextBridge.exposeInMainWorld("config", {
    get: () => ({ language: "en" }), ready: async () => {}, onChange: () => () => {},
  });
  contextBridge.exposeInMainWorld("hightex", {
    categories: () => ipcRenderer.invoke("test:categories"),
    pendingCategoryFormat: (_, previous) => ipcRenderer.invoke("test:pending", previous),
    onCategoriesChanged: callback => {
      const notify = () => callback();
      ipcRenderer.on("test:changed", notify);
      return () => ipcRenderer.off("test:changed", notify);
    },
    latestCategoryFormat: () => ipcRenderer.invoke("test:latest"),
    categoryPackage: digest => ipcRenderer.invoke("test:package", digest),
    submission: {
      preview: (...args) => ipcRenderer.invoke("hightex:snapshot:preview", ...args),
      releasePreview: key => ipcRenderer.invoke("hightex:snapshot:release", key),
      pdf: key => ipcRenderer.invoke("hightex:snapshot:pdf", key),
    },
  });
  contextBridge.exposeInMainWorld("ipcRenderer", {
    send: (...args) => ipcRenderer.send(...args),
    on: (...args) => { ipcRenderer.on(...args); return () => ipcRenderer.removeListener(...args); },
    off: (...args) => ipcRenderer.off(...args),
    invoke: (...args) => ipcRenderer.invoke(...args),
  });
  contextBridge.exposeInMainWorld("snapshotPrint", {
    init: request => ipcRenderer.invoke("snapshot:pdf:init:" + request),
    error: (...args) => ipcRenderer.send("snapshot:pdf:error", ...args),
    result: (...args) => ipcRenderer.send("snapshot:pdf:result", ...args),
  });`,
);
const viewer = `<!doctype html><div id="viewer"></div><script type="module">
  import React from "react";
  import { createRoot } from "react-dom/client";
  import { SubmissionSnapshotViewer } from "/src/components/submission/snapshot-viewer.tsx";
  import { readSnapshot } from "/src/review/snapshot-reader.ts";
  import "/src/App.css";
  const root = createRoot(document.getElementById("viewer"));
  window.mount = async (bytes, source) => {
    try {
      const snapshot = await readSnapshot(new Uint8Array(bytes), source);
      root.render(React.createElement(React.StrictMode, null,
        React.createElement(SubmissionSnapshotViewer, {
          key: snapshot.sha256,
          snapshot,
          onBack: () => root.unmount(),
        })));
    } catch (error) { window.mountError = String(error?.stack || error); }
  };
  window.frameDoc = () => document.querySelector("iframe")?.contentDocument;
  window.exportButton = () => [...document.querySelectorAll("button")].find(b => b.textContent === "Export PDF");
</script>`;
const png = new Uint8Array(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
));
const fixture = (author, variant) => {
  const text = value => ({ type: "text", text: value });
  const paragraph = (...content) => ({ type: "paragraph", content });
  const cell = (type, value) => ({ type, content: [paragraph(text(value))] });
  const rows = Array.from({ length: 90 }, (_, index) => ({
    type: "tableRow",
    content: [cell("tableCell", `Row ${index + 1}`), cell("tableCell", `Value ${index + 1}`)],
  }));
  const entries = {
    "manifest.json": strToU8(
      JSON.stringify({
        format: "json",
        schema_version: 2,
        version: 2,
        document: {
          id: "shared-id",
          title: { id: `${variant} ${author || "Legacy"}`, en: "Demo" },
          category: "1",
          keywords: { id: ["demo"], en: [] },
        },
      }),
    ),
    "files/config.json": strToU8(
      JSON.stringify({
        statementDate: "2026-10-21",
        consentDate: "2026-10-21",
        validityDate: "2026-10-21",
        intern:
          variant === "intern"
            ? {
                onsite_at: "Demo Company",
                advisor: { name: "Company Advisor", nip: "INST" },
                validity: "2026-10-21",
              }
            : undefined,
      }),
    ),
    "files/chapters/1.json": strToU8(
      JSON.stringify([
        { type: "heading", attrs: { level: 1 }, content: [text("PENDAHULUAN")] },
        paragraph(
          text(`Chapter for ${author || "Legacy"}. `),
          { type: "cite", attrs: { cite: "preview-ref" } },
        ),
        {
          type: "figureTable",
          attrs: { id: "fixture-table", figureId: "fixture-table" },
          content: [
            { type: "figcaption", content: [text("Tabel lintas halaman")] },
            {
              type: "table",
              content: [
                {
                  type: "tableRow",
                  content: [cell("tableHeader", "Kolom"), cell("tableHeader", "Nilai")],
                },
                ...rows,
              ],
            },
          ],
        },
        {
          type: "imageFigure",
          attrs: { id: "fixture-figure", figureId: "fixture-figure" },
          content: [
            { type: "image", attrs: { src: "fixture", width: 120 } },
            { type: "figcaption", content: [text("Diagram sistem")] },
          ],
        },
        paragraph(text("Table ends here")),
      ]),
    ),
    "files/chapters/attachment.json": strToU8(
      JSON.stringify([paragraph(text("Attachment body"))]),
    ),
    "files/assets/images/fixture.png": png,
    "files/assets/references.json": strToU8(
      JSON.stringify({
        "preview-ref": `@book{preview-ref,author={${author || "Legacy"}},title={A shared reference},year={2026},publisher={Demo}}`,
      }),
    ),
    "files/assets/aliases.json": strToU8(
      JSON.stringify([{ key: "API", value: "Application Programming Interface" }]),
    ),
  };
  if (author)
    entries["files/profile.json"] = strToU8(
      JSON.stringify({
        name: author,
        nim: author === "Student A" ? "A001" : "B002",
        advisorName: "Advisor",
        advisorNip: "NIP",
        cv: `<p>Biography ${author}</p>`,
      }),
    );
  return {
    file: zipSync(entries),
    documentId: "shared-id",
    source: { kind: "local", filename: "demo.hightex" },
  };
};
app
  .whenReady()
  .then(async () => {
    const root = path.resolve(__dirname, "../..");
    const printer = require("./editor-pdf-experimental.cjs").prepare({ root, artifacts: profile });
    vite = await (await import("vite")).createServer({
      configFile: false,
      root,
      cacheDir: path.join(profile, "vite"),
      plugins: [(await import("@vitejs/plugin-react")).default(), (await import("@tailwindcss/vite")).default()],
      resolve: { alias: { "@": path.join(root, "src") } },
      server: { middlewareMode: true, hmr: false },
      logLevel: "error",
    });
    server = createServer(async (req, res) => {
      if (await printer.serve(req, res, vite)) return;
      if (req.url === "/viewer") {
        res.setHeader("Content-Type", "text/html");
        res.end(await vite.transformIndexHtml(req.url, viewer));
        return;
      }
      if (req.url.startsWith("/submission/print/")) {
        res.setHeader("Content-Type", "text/html");
        res.end(await vite.transformIndexHtml(req.url, `<!doctype html><div id="root"></div><script type="module" src="/src/main.tsx"></script>`));
        return;
      }
      vite.middlewares(req, res);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    printer.connect(base);
    ipcMain.handle("test:categories", () => [category]);
    let hxc;
    ipcMain.handle("test:pending", (_, previous) =>
      previous.digest === hxc.identity.digest ? undefined : hxc.identity);
    let desktopBlocked = false, packageMissing = false;
    ipcMain.handle("test:latest", () => hxc && (desktopBlocked
      ? { status: "blocked", identity: hxc.identity, reason: "desktop-version", minDesktopVersion: "9.9.9" }
      : { status: "ready", identity: hxc.identity }));
    ipcMain.handle("test:package", (_, digest) => {
      assert.equal(digest, hxc.identity.digest);
      if (packageMissing) throw Error("offline");
      return hxc;
    });
    const compiled = ts.transpileModule(
      readFileSync(
        path.resolve(
          __dirname,
          "../../electron/service/snapshot-pdf-service.ts",
        ),
        "utf8",
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
        },
      },
    ).outputText;
    const reviewSession = {
      sessionId: "advisor-session",
      accountId: "24",
      serverUrl: "http://fixture/api/",
    };
    let sessionActive = true,
      reviewAllowed = true,
      requestedFile;
    let contextCalls = 0;
    const modules = {
      "./editor-pdf-experimental-service": printer,
      electron: {
        BrowserWindow,
        ipcMain,
        dialog: { showSaveDialog: async () => ({ canceled: true }) },
      },
      "pdf-lib": require("pdf-lib"),
      "node:crypto": require("node:crypto"),
      "node:path": path,
      "./config-service": {
        ConfigService: {
          get: () => ({
            export: { exportTimeout: 30000, saveFolder: profile },
          }),
        },
      },
      "node:fs/promises": require("node:fs/promises"),
      "../main/application": {
        Application: {
          instance: {
            preloadEntry: preload,
            resolveRendererUrl: (route) => base + route,
          },
        },
      },
      "./submission-service": {
        submissionService: {
          context() {
            contextCalls++;
            return sessionActive
              ? { ok: true, data: reviewSession }
              : { ok: false, error: { code: "not_authenticated" } };
          },
          file: async (input) => {
            assert.equal(input.documentId, "server-document");
            assert.equal(input.submissionId, "87");
            return reviewAllowed
              ? {
                  ok: true,
                  data: {
                    file: requestedFile.file,
                    sha256: require("node:crypto")
                      .createHash("sha256")
                      .update(requestedFile.file)
                      .digest("hex"),
                  },
                }
              : { ok: false, error: { code: "forbidden" } };
          },
        },
      },
    };
    // Compile in the main Node realm: Electron frame wrappers cannot cross vm realms.
    const Module = require("node:module");
    const fixtureModule = new Module(
      path.join(profile, "snapshot-pdf-service.cjs"),
      module,
    );
    fixtureModule.require = (name) => {
      assert.ok(name in modules, name);
      return modules[name];
    };
    fixtureModule._compile(
      compiled,
      (fixtureModule.filename = path.join(profile, "snapshot-pdf-service.cjs")),
    );
    const Service = fixtureModule.exports.SnapshotPDFService;
    const service = new Service();
    const signal = AbortSignal.timeout(240000);
    let latestMetrics;
    const generate = async (input) => {
      const payload = await service.capture(input, signal);
      latestMetrics = {
        text: payload.snapshot.html,
        pages: payload.snapshot.pages,
        sections: payload.snapshot.sections,
        fingerprint: payload.snapshot.fingerprint,
      };
      return service.generate(input, payload, signal);
    };
    if (!process.argv.includes("--viewer")) {
      for (const variant of ["thesis", "proposal", "intern"]) {
        category = {
          id: 1,
          name: variant,
          variant,
          chapters: [{ chapter: "1", title: "PENDAHULUAN" }],
        };
        for (const author of ["Student A", "Student B"]) {
          latestMetrics = undefined;
          const input = fixture(author, variant);
          const original = Buffer.from(input.file);
          const bytes = await generate(input);
          assert.deepEqual(
            Buffer.from(input.file),
            original,
            "Capture mutated the submitted archive bytes",
          );
          const pdf = await PDFDocument.load(bytes);
          writeFileSync(path.join(profile, `${variant}-${author}.pdf`), bytes);
          assert.equal(pdf.getAuthor(), author);
          assert.equal(pdf.getTitle(), `${variant} ${author}`);
          assert.ok(pdf.getPageCount() > 1);
          assert.equal(
            JSON.parse(pdf.getSubject()).sha256,
            require("node:crypto")
              .createHash("sha256")
              .update(input.file)
              .digest("hex"),
          );
          assert.ok(latestMetrics.text.includes(author));
          assert.ok(
            !latestMetrics.text.includes(
              author === "Student A" ? "Student B" : "Student A",
            ),
          );
          const ids = latestMetrics.sections.map(section => section.id);
          if (variant === "thesis") {
            for (const id of [
              "cover", "consent", "validity", "haki", "statement", "foreword",
              "abstract", "abstract-en", "toc", "tot", "tof", "abbrevation",
              "1", "bibliography", "attachment", "cv",
            ])
              assert.ok(ids.includes(id), `${variant}/${author}: missing section ${id}`);
            assert.equal(ids[0], "cover");
            assert.equal(ids.at(-1), "cv");
            assert.ok(
              ids.indexOf("1") < ids.indexOf("bibliography") &&
                ids.indexOf("bibliography") < ids.indexOf("attachment"),
            );
          }
          assert.ok(latestMetrics.sections.every(section => section.pages >= 1));
          assert.ok(latestMetrics.fingerprint);
          for (const marker of [
            "PENDAHULUAN",
            "Tabel lintas halaman",
            "Diagram sistem",
            "Attachment body",
            "A shared reference",
            "DAFTAR SINGKATAN",
            "Application Programming Interface",
            `Biography ${author}`,
          ])
            assert.ok(
              latestMetrics.text.includes(marker),
              `${variant}/${author}: capture is missing ${marker}`,
            );

          assert.equal(
            pdf.getPageCount(),
            latestMetrics.pages,
            "all captured pages including CV",
          );
          assert.equal(BrowserWindow.getAllWindows().length, 0);
        }
        console.log(
          JSON.stringify({
            variant,
            pdfAuthorsIsolated: true,
            metadataVerified: true,
            windowsCleaned: true,
          }),
        );
      }
      sessionActive = false;
      const offline = await generate(fixture("Student A", "intern"));
      assert.equal(
        (await PDFDocument.load(offline)).getAuthor(),
        "Student A",
        "Local offline capture lost its author",
      );
      assert.equal(
        contextCalls,
        0,
        "Offline local capture must not read the actor session",
      );
      sessionActive = true;
      const legacy = await PDFDocument.load(
        await generate(fixture("", "intern")),
      );
      assert.equal(legacy.getAuthor(), "");
      assert.equal(JSON.parse(legacy.getSubject()).incomplete, true);
      assert.equal(contextCalls, 0, "Local PDF must not read the actor session");
      assert.equal(
        await service.export(fixture("Student A", "intern"), undefined, signal),
        null,
      );
    }
    requestedFile = fixture("Student A", "intern");
    const sha256 = require("node:crypto")
      .createHash("sha256")
      .update(requestedFile.file)
      .digest("hex");
    const cloud = {
      ...requestedFile,
      source: {
        kind: "submission",
        session: reviewSession,
        documentId: "server-document",
        submissionId: "87",
        sha256,
      },
    };
    if (!process.argv.includes("--viewer")) {
      const frozen = await service.capture(cloud, signal);
      const cloudPDF = await PDFDocument.load(await service.generate(cloud, frozen, signal));
      assert.equal(cloudPDF.getAuthor(), "Student A");
      assert.equal(JSON.parse(cloudPDF.getSubject()).submissionId, "87");
      reviewAllowed = false;
      await assert.rejects(service.generate(cloud, frozen, signal), /forbidden/);
      reviewAllowed = true;
      await assert.rejects(
        generate({
          ...cloud,
          source: { ...cloud.source, sha256: "f".repeat(64) },
        }),
        /integrity_failed/,
      );
      sessionActive = false;
      await assert.rejects(generate(cloud), /session_changed/);
      sessionActive = true;
    }
    assert.equal(BrowserWindow.getAllWindows().length, 0);
    const handlers = new Module(path.join(profile, "handlers.cjs"), module);
    handlers.require = name => ({
      "../service/snapshot-pdf-service": { SnapshotPDFService: Service },
      "../utilities/ipc-main": { IPCMain: ipcMain },
      "../service/logger-service": { LoggerService: { write: console.error } },
    })[name];
    handlers._compile(ts.transpileModule(
      readFileSync(path.join(root, "electron/handlers/snapshot-preview-handlers.ts"), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText, path.join(profile, "handlers.cjs"));
    handlers.exports.SnapshotPreviewHandlers.register();
    const update = version => {
      const bytes = require("../helpers/category-archive.cjs").categoryFixture(1, version);
      const digest = require("node:crypto").createHash("sha256").update(bytes).digest("hex");
      hxc = { bytes, identity: { categoryId: 1, resourceVersion: version, digest } };
    };
    update("1.0.0");
    sessionActive = false;
    const offlineContextCalls = contextCalls;
    const offlineInput = fixture("Student A", "thesis");
    const offlineOriginal = Buffer.from(offlineInput.file);
    const offlineHxc = await PDFDocument.load(await generate(offlineInput));
    assert.equal(offlineHxc.getAuthor(), "Student A");
    assert.deepEqual(Buffer.from(offlineInput.file), offlineOriginal);
    assert.equal(contextCalls, offlineContextCalls,
      "Offline local capture with HXC available must not read the actor session");
    sessionActive = true;
    category = { id: 2, name: "Unrelated", variant: "thesis", chapters: [] };
    const filePath = path.join(profile, "viewer.pdf");
    modules.electron.dialog.showSaveDialog = async () => ({ filePath, canceled: false });
    let captures = 0;
    ipcMain.on("snapshot:pdf:result", () => captures++);
    const win = new BrowserWindow({ show: false, webPreferences: { preload, backgroundThrottling: false } });
    const js = script => win.webContents.executeJavaScript(script);
    const wait = async condition => {
      for (let attempt = 0; attempt < 300; attempt++) {
        if (await condition()) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw Error("Viewer timeout: " + JSON.stringify({
        body: await js("document.body.innerText.slice(0, 400)"),
        mountError: await js("window.mountError"),
      }));
    };
    await win.loadURL(base + "/viewer");
    const mountViewer = () =>
      js(`mount(${JSON.stringify([...cloud.file])}, ${JSON.stringify(cloud.source)})`);
    const refreshViewer = () => js(
      `[...document.querySelectorAll("button")].find(button => button.getAttribute("aria-label") === "Refresh").click()`,
    );
    desktopBlocked = true;
    await mountViewer();
    await wait(() => js("document.body.innerText.includes('HighTex Desktop 9.9.9')"));
    assert.equal(await js("exportButton()?.disabled"), true);
    desktopBlocked = false;
    packageMissing = true;
    await refreshViewer();
    await wait(() => js("document.body.innerText.includes('document format is unavailable')"));
    packageMissing = false;
    await refreshViewer();
    await wait(() => js("exportButton()?.disabled === false"));
    const pages = await js("frameDoc().querySelectorAll('[data-page-chrome]').length");
    assert.ok(pages > 1);
    assert.ok(await js("frameDoc().body.innerText.includes('Chapter for Student A')"));
    assert.equal(await js("frameDoc().querySelectorAll('.pagedjs_page').length"), 0);
    assert.ok(await js("frameDoc().documentElement.scrollHeight > frameDoc().documentElement.clientHeight"));
    const coverage = await js(`(() => {
      const doc = frameDoc();
      const pages = [...doc.querySelectorAll("[data-page-chrome]")];
      const pageOf = node => {
        const rect = node.getBoundingClientRect();
        return pages.findIndex(page => page.getBoundingClientRect().bottom > rect.top + 1);
      };
      const rows = [...doc.querySelectorAll("[data-print-context] tr")];
      const rowPage = label => {
        const row = rows.find(candidate => candidate.innerText.includes(label));
        return row === undefined ? -1 : pageOf(row);
      };
      const images = [...doc.querySelectorAll("[data-print-context] img")];
      const text = doc.body.innerText;
      return {
        paged: doc.querySelectorAll(".pagedjs_page").length,
        tableRows: rows.length,
        firstRow: rowPage("Row 1"),
        lastRow: rowPage("Row 90"),
        images: images.map(image => ({
          portable: image.src.startsWith("data:image/"),
          loaded: image.complete && image.naturalWidth > 0,
          width: image.width,
        })),
        text: {
          chapter: text.includes("Chapter for Student A"),
          table: text.includes("Tabel lintas halaman"),
          figure: text.includes("Diagram sistem"),
          attachment: text.includes("Attachment body"),
          reference: text.includes("A shared reference"),
          cv: text.includes("Biography Student A"),
          indexes: ["TOC", "TOT", "TOF", "TOA"].every(label => text.includes(label)),
        },
        links: [...doc.querySelectorAll("[data-print-context] a[href]")].map(link => {
          const href = link.getAttribute("href");
          return { href, resolved: href === "#" ||
            Boolean(href?.startsWith("#") && doc.getElementById(href.slice(1))) };
        }),
      };
    })()`);
    assert.equal(coverage.paged, 0);
    assert.ok(coverage.text.indexes, "Generated TOC/TOT/TOF/TOA pages are missing");
    assert.ok(coverage.links.length > 0, "Snapshot navigation links are missing");
    assert.ok(coverage.links.every(link => link.resolved),
      "Snapshot link does not resolve to a local destination: " + JSON.stringify(coverage.links));
    assert.ok(coverage.tableRows >= 91, "Table rows were dropped");
    assert.ok(coverage.firstRow >= 0 && coverage.lastRow > coverage.firstRow,
      "Cross-page table did not continue on a later page");
    assert.ok(coverage.images.length > 0 && coverage.images.every(image =>
      image.portable && image.loaded && image.width === 120),
    "Figure image is not portable or loaded: " + JSON.stringify(coverage.images));
    for (const [marker, present] of Object.entries(coverage.text))
      assert.ok(present, `Viewer is missing ${marker}`);
    await js("document.querySelector('[role=switch]').click()");
    await wait(() => js("frameDoc().body.classList.contains('indicator')"));
    const position = await js(`(() => {
      const doc = frameDoc();
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.data.includes("Diagram sistem")) continue;
        const start = node.data.indexOf("Diagram sistem");
        const range = doc.createRange();
        range.setStart(node, start);
        range.setEnd(node, start + "Diagram sistem".length);
        const selection = doc.defaultView.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        const rect = range.getBoundingClientRect();
        const pages = [...doc.querySelectorAll("[data-page-chrome]")];
        const index = pages.findIndex(p => p.getBoundingClientRect().bottom > rect.top);
        const page = pages[index].getBoundingClientRect();
        return {page:index + 1, width:page.width, height:page.height,
          x:rect.left - page.left,y:rect.top - page.top,w:rect.width,h:rect.height,
          selected:selection.toString()};
      }
    })()`);
    assert.ok(position?.page);
    assert.equal(position.selected, "Diagram sistem", "Snapshot text is not selectable");
    console.log(JSON.stringify({position}));
    update("1.1.0");
    win.webContents.send("test:changed");
    await wait(() => js("document.body.innerText.includes('New format available')"));
    await js("exportButton().click()");
    await wait(() => require("node:fs").existsSync(filePath));
    const exported = await PDFDocument.load(readFileSync(filePath));
    assert.equal(exported.getPageCount(), pages);
    assert.equal(exported.getAuthor(), "Student A");
    assert.equal(captures, 1);
    const pdfText = execFileSync("pdftotext", ["-layout", filePath, "-"], { encoding: "utf8" });
    for (const marker of [
      "PENDAHULUAN", "Tabel lintas halaman", "Diagram sistem",
      "Attachment body", "A shared reference", "Biography Student A", "Row 90",
      "TOC", "TOT", "TOF", "TOA", "xiii",
    ])
      assert.ok(pdfText.includes(marker), `PDF text is missing ${marker}`);
    const anchor = pdfAnchor(filePath, ["Diagram", "sistem"]);
    assert.ok(anchor, "PDF is missing the measured content anchor");
    assert.equal(anchor.page, position.page,
      `Anchor page differs: viewer ${position.page}, PDF ${anchor.page}`);
    const expected = {
      xMin: position.x * 0.75,
      xMax: (position.x + position.w) * 0.75,
      // A line box starts above the glyph box; compare both actual extents.
      yMin: position.y * 0.75,
      yMax: (position.y + position.h) * 0.75,
    };
    const delta = Object.fromEntries(
      Object.entries(expected).map(([key, value]) => [key, anchor[key] - value]),
    );
    console.log(JSON.stringify({ anchor, expected, delta }));
    assert.ok(Math.abs(delta.xMin) < 2, `PDF left extent differs: ${delta.xMin.toFixed(3)}pt`);
    assert.ok(Math.abs(delta.xMax) < 2, `PDF right extent differs: ${delta.xMax.toFixed(3)}pt`);
    assert.ok(Math.abs(delta.yMin) < 4, `PDF top extent differs: ${delta.yMin.toFixed(3)}pt`);
    assert.ok(Math.abs(delta.yMax) < 8, `PDF bottom extent differs: ${delta.yMax.toFixed(3)}pt`);
    const paper = exported.getPage(0).getSize();
    assert.ok(Math.abs(paper.width - position.width * 0.75) < 1.5,
      `PDF width ${paper.width} does not match viewer ${position.width}px`);
    assert.ok(Math.abs(paper.height - position.height * 0.75) < 1.5,
      `PDF height ${paper.height} does not match viewer ${position.height}px`);
    let paperDelta = 0;
    for (const page of exported.getPages()) {
      const size = page.getSize();
      paperDelta = Math.max(paperDelta,
        Math.abs(size.width - paper.width), Math.abs(size.height - paper.height));
    }
    // Chromium rounds CSS px to pt per page; 0.03pt is the observed unit-conversion residual.
    assert.ok(paperDelta < 0.1,
      `Mixed PDF paper sizes (max ${paperDelta.toFixed(4)}pt): ${JSON.stringify(exported.getPages().map(p => p.getSize()))}`);
    console.log(JSON.stringify({ paper: { width: paper.width, height: paper.height, maxDelta: paperDelta } }));
    const old = await js("new URL(document.querySelector('iframe').src).searchParams.get('request')");
    await wait(() => js("!exportButton().disabled"));
    await js("[...document.querySelectorAll('button')].find(b => b.textContent.includes('New format available')).click()");
    await wait(() => js("document.body.innerText.includes('1.1.0') && exportButton()?.disabled === false"));
    assert.equal(captures, 2);
    assert.deepEqual(await js(`hightex.submission.pdf("${old}")`), { error: "session_changed" });
    const refreshedPages = await js("frameDoc().querySelectorAll('[data-page-chrome]').length");
    require("node:fs").rmSync(filePath, { force: true });
    await js("exportButton().click()");
    await wait(() => require("node:fs").existsSync(filePath));
    const refreshed = await PDFDocument.load(readFileSync(filePath));
    assert.equal(refreshed.getPageCount(), refreshedPages);
    assert.equal(refreshed.getAuthor(), "Student A");
    assert.equal(captures, 2, "Export after reload captured a new document instead of reusing the session result");
    assert.ok(
      execFileSync("pdftotext", ["-layout", filePath, "-"], { encoding: "utf8" })
        .includes("PENDAHULUAN"),
      "Refreshed export is not the reloaded document",
    );
    const revisionB = fixture("Student B", "intern");
    requestedFile = revisionB;
    const previousHandle = await js("new URL(document.querySelector('iframe').src).searchParams.get('request')");
    await js(`mount(${JSON.stringify([...revisionB.file])}, ${JSON.stringify({
      ...cloud.source,
      sha256: require("node:crypto").createHash("sha256").update(revisionB.file).digest("hex"),
    })})`);
    await wait(() => js(
      "frameDoc()?.body.innerText.includes('Student B') && !frameDoc()?.body.innerText.includes('Student A')",
    ));
    assert.deepEqual(await js(`hightex.submission.pdf("${previousHandle}")`), { error: "session_changed" });
    const switchedPages = await js("frameDoc().querySelectorAll('[data-page-chrome]').length");
    require("node:fs").rmSync(filePath, { force: true });
    await js("exportButton().click()");
    await wait(() => require("node:fs").existsSync(filePath));
    const switched = await PDFDocument.load(readFileSync(filePath));
    assert.equal(switched.getPageCount(), switchedPages);
    assert.equal(switched.getAuthor(), "Student B");
    assert.equal(captures, 3, "Export after switching revision reused the previous session");
    assert.ok(
      execFileSync("pdftotext", ["-layout", filePath, "-"], { encoding: "utf8" })
        .includes("Student B"),
      "Export after switching revision does not match the displayed revision",
    );
    reviewAllowed = false;
    const active = await js("new URL(document.querySelector('iframe').src).searchParams.get('request')");
    assert.deepEqual(await js(`hightex.submission.pdf("${active}")`), { error: "forbidden" });
    win.destroy();
    console.log({ viewer: "passed", pages, captures, filePath });
    if (process.argv.includes("--viewer")) return;
    console.log(
      JSON.stringify({
        snapshotPDF: "passed",
        legacyAuthorAbsent: true,
        submissionAuthorAndAccessGuards: true,
        cancelCreatesNoPDF: true,
        artifacts: profile,
      }),
    );
  })
  .then(async () => {
    server?.close();
    await vite?.close();
    app.exit(0);
  })
  .catch(async (error) => {
    console.error(error.stack || error);
    for (const win of BrowserWindow.getAllWindows()) win.destroy();
    server?.close();
    await vite?.close();
    app.exit(1);
  });
