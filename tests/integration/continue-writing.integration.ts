// Actual local dashboard + native IndexedDB, fixture IPC. No Electron/app build.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { desktopRoot } from "./workflow-fixture";

const { values } = parseArgs({
  options: {
    "chrome-path": { type: "string" },
    "server-dir": { type: "string" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/continue-writing.integration.ts [--chrome-path <executable>] [--server-dir <checkout>]\nActual local dashboard, temporary Chrome/IndexedDB and fixture open IPC; no build.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-continue-writing-"));
const report = {
  complete: false,
  steps: [] as string[],
  errors: [] as string[],
  lastWait: undefined as string | undefined,
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "continue-writing.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {Toaster} from 'sonner';import {MemoryRouter} from 'react-router-dom';import '/src/App.css';
import {Dashboard} from '/src/pages/local.tsx';import {MultiSelectProvider} from '/src/context/multi-select-context.tsx';
import {ConfigContext} from '/src/context/config-context.tsx';import {setCurrentLanguage} from '/src/utils/lang.ts';import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
const db=HighTexDB.getInstance();await db.open();
const doc=(id,date)=>({id,title:id,altTitle:'',category:'1',config:{},keywords:{indonesian:[],english:[]},updatedAt:new Date(date)});
await db.documents.bulkPut([doc('Older document','2026-12-01'),{...doc('Newest document','2026-12-04'),file:'/fixture/newest.hightex'},
 {...doc('Branch','2026-12-05'),parentId:'Older document'},
 {...doc('Recovery','2026-12-06'),recovery:{sourceDocumentId:'Older document',sourceTitle:'Older document',createdAt:1,revision:'v1'}}]);
let categoriesFailed=false,refreshCategories,resolveOpen,openFails=false;const actions=[];
window.hightex={categoryFormats:async()=> (await window.hightex.categories()).map(category=>({category})), categories:async()=>{if(categoriesFailed)throw Error('fixture offline');return[{id:1,name:'Thesis',variant:'thesis',chapters:[]}]},onCategoriesChanged:callback=>{refreshCategories=callback;return()=>{refreshCategories=undefined}}};
window.editor={open:async(id,file)=>{actions.push({id,file});if(openFails)throw Error('fixture open failure');await new Promise(resolve=>resolveOpen=resolve)}};
const before=JSON.stringify(await db.documents.toArray());let setLanguage;
window.__continue={actions,resolve:()=>resolveOpen?.(),unchanged:async()=>JSON.stringify(await db.documents.toArray())===before,
 failOpen:()=>{openFails=true},offline:()=>{categoriesFailed=true;refreshCategories?.()},language:value=>setLanguage(value),remove:async id=>db.documents.delete(id)};
function Fixture(){const[language,changeLanguage]=useState('id');setLanguage=changeLanguage;setCurrentLanguage(language);
return <ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}><MemoryRouter><MultiSelectProvider><div className="workspace p-4"><Dashboard/></div><Toaster/></MultiSelectProvider></MemoryRouter></ConfigContext.Provider>}
createRoot(document.getElementById('root')).render(<React.StrictMode><Fixture/></React.StrictMode>);`;
let browser: { close(): Promise<void> } | undefined,
  dev: Awaited<ReturnType<typeof createServer>> | undefined;
let screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => process.exit(1), 90000);
try {
  dev = await createServer({
    root: desktopRoot,
    configFile: false,
    cacheDir: path.join(artifacts, "vite"),
    logLevel: "error",
    plugins: [
      react(),
      tailwind(),
      {
        name: "continue-writing-fixture",
        resolveId: (id) => (id === "/__continue.tsx" ? id : undefined),
        load: (id) => (id === "/__continue.tsx" ? entry : undefined),
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url !== "/") return next();
            const html = await server.transformIndexHtml(
              "/",
              '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/__continue.tsx"></script></body></html>',
            );
            res.setHeader("Content-Type", "text/html");
            res.end(html);
          });
        },
      },
    ],
    resolve: {
      alias: { "@": path.join(desktopRoot, "src") },
      dedupe: ["react", "react-dom"],
    },
    server: { host: "127.0.0.1", port: 0 },
  });
  await dev.listen();
  const address = dev.httpServer!.address();
  assert.ok(address && typeof address !== "string");
  const requireServer = createRequire(
    path.join(
      path.resolve(
        values["server-dir"] ?? path.join(desktopRoot, "../hightex"),
      ),
      "package.json",
    ),
  );
  const puppeteer = requireServer("puppeteer");
  const chrome = await puppeteer.launch({
    headless: true,
    pipe: true,
    timeout: 10000,
    executablePath:
      values["chrome-path"] ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    userDataDir: path.join(artifacts, "chrome"),
  });
  browser = chrome;
  const page = await chrome.newPage();
  page.setDefaultTimeout(14000);
  await page.setViewport({ width: 1200, height: 1000 });
  screenshot = () =>
    page.screenshot({
      path: path.join(artifacts, "failed.png"),
      fullPage: true,
    });
  page.on("pageerror", (error: Error) => {
    report.errors.push(error.message);
    save();
  });
  const fixture = (expression: string) => page.evaluate(expression);
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  await page.goto(`http://127.0.0.1:${address.port}/`);
  await wait(
    `document.querySelector('[data-document-resume]')?.dataset.documentResume==='Newest document'`,
  );
  assert.equal(
    await fixture(`document.querySelector('[data-document-resume-title]').textContent`),
    "Newest document",
  );
  await page.screenshot({ path: path.join(artifacts, "continue-desktop.png") });
  await page.click("[data-document-resume]");
  await wait(
    `document.querySelector('[data-document-resume][aria-busy="true"]')?.disabled &&
     document.querySelector('[data-document-resume]').textContent==='Membuka dokumen…'`,
  );
  await fixture(`document.querySelector('[data-document-resume]').click()`);
  assert.deepEqual(await fixture("window.__continue.actions"), [
    { id: "Newest document", file: "/fixture/newest.hightex" },
  ]);
  await fixture("window.__continue.resolve()");
  await wait(`!document.querySelector('[data-document-resume]').disabled`);
  assert.equal(await fixture("window.__continue.unchanged()"), true);
  step(
    "Continue selects the newest authored main document, preserves its file argument, locks duplicate opens and writes no document data",
  );
  await page.type("[data-tour=document-search]", "Older");
  await wait(`!document.querySelector('[data-document-resume]')`);
  await page.$eval(
    "[data-tour=document-search]",
    (element: HTMLInputElement) => {
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      set.call(element, "");
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
  );
  await wait(`document.querySelector('[data-document-resume]')`);
  await fixture('window.__continue.language("en")');
  await wait(
    `document.querySelector('[data-document-resume]').textContent==='Continue writing'`,
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await fixture("document.documentElement.scrollWidth > innerWidth"),
    false,
  );
  await page.screenshot({
    path: path.join(artifacts, "continue-phone-en.png"),
    fullPage: true,
  });
  await fixture('window.__continue.language("id")');
  await wait(
    `document.querySelector('[data-document-resume]').textContent==='Lanjutkan menulis'`,
  );
  step(
    "Search does not offer an unrelated continue target; live ID/EN and 390px layout remain usable",
  );
  await fixture("window.__continue.offline()");
  await page.setOfflineMode(true);
  await wait(
    `document.querySelector('[data-document-resume]') && document.body.textContent.includes('Kategori belum berhasil dimuat.')`,
  );
  // Existing local category failure retry does not block the document library.
  await fixture("window.__continue.failOpen()");
  await page.click("[data-document-resume]");
  await wait(
    `document.querySelector('[data-document-resume]') && !document.querySelector('[data-document-resume]').disabled`,
  );
  assert.equal(await fixture("window.__continue.actions.length"), 2);
  assert.equal(await fixture("window.__continue.unchanged()"), true);
  await fixture('window.__continue.remove("Newest document")');
  await wait(
    `document.querySelector('[data-document-resume]')?.dataset.documentResume==='Older document'`,
  );
  await fixture('window.__continue.remove("Older document")');
  await wait(`!document.querySelector('[data-document-resume]')`);
  assert.ok(await page.$("[data-tour=document-create]"));
  assert.deepEqual(report.errors, []);
  step(
    "Local continue remains available offline when category refresh fails; handled open failure unlocks it; live deletion removes stale targets while recovery/branches never become the default",
  );
  report.complete = true;
  save();
  console.log("PASS continue writing; artifacts:", artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unknown continue fixture failure";
  save();
  console.error(
    "FAIL continue writing:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await browser?.close();
  await dev?.close();
}
