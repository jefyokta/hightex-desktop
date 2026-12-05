// Bounded DOM/interaction fixture. Real summary component; fixture IPC data, no app build.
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
    "Usage: bun run test:integration:document-versions [--chrome-path <executable>] [--server-dir <checkout>]\nReal summary DOM with fixture IPC; uses the server checkout's installed Puppeteer.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(
  path.join(tmpdir(), "hightex-document-versions-ui-"),
);
const report: {
  complete: boolean;
  steps: string[];
  errors: string[];
  lastExpectedText?: string;
  failure?: string;
} = { complete: false, steps: [], errors: [] };
const save = () =>
  writeFileSync(
    path.join(artifacts, "document-versions-ui.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import '/src/App.css';
import {DocumentVersionSummary} from '/src/components/editor/document-version-summary.tsx';
import {ConfigContext} from '/src/context/config-context.tsx';import {setCurrentLanguage} from '/src/utils/lang.ts';
import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
const listeners=new Set(),workspaceListeners=new Set();let signedIn=true,hash='base',historyFailed=false;
const session={sessionId:'fixture-session',accountId:'student-one',serverUrl:'https://example.test/api/'};
const binding={...session,localDocumentId:'local-one',serverDocumentId:'server-one',baseSha256:'base'};
const receipt=(id,recipient)=>({id,documentId:'server-one',title:'Fixture',studentName:null,ownerId:'student-one',recipientId:recipient,
recipientName:recipient==='one'?'Pembimbing Satu':'Pembimbing Dua',recipientRoles:{},status:'waiting_for_review',createdAt:'2026-12-04T00:00:00Z',reviewedAt:null,snapshotPurgedAt:null});
window.hightex={cloud:{context:async()=>{if(!signedIn)throw Error('cloud_error:not_authenticated');return session},binding:async()=>binding,
list:async()=>({commits:[{id:1,document_id:'server-one',sha256:hash,type:'current',updated_at:'2026-12-04T00:00:00Z'}]})},
submission:{context:async()=>({ok:true,data:session}),history:async()=>historyFailed?{ok:false,error:{code:'request_failed'}}:{ok:true,data:{session,documentId:'server-one',ownerId:'student-one',items:[receipt('newest-one','one'),receipt('older-one','one'),receipt('newest-two','two')]}}}};
window.session={onChange:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}};
window.workspaces={onChange:fn=>{workspaceListeners.add(fn);return()=>workspaceListeners.delete(fn)}};
const actions=[];window.editor={openWorkspaceSection:async section=>{actions.push(section)}};
const chapter={document:{id:'local-one'},frozen:true,getDocumentId:()=> 'local-one'};
let language,setLanguage,fileState,setFileState;
function Fixture(){[language,setLanguage]=useState('id');[fileState,setFileState]=useState({ready:true,saving:false,missing:false,modified:true,path:'/fixture/document.hightex'});
setCurrentLanguage(language);return <ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}>
<DocumentVersionSummary open onOpenChange={()=>{}} editor={null} chapter={chapter} state={fileState} onSave={()=>{setFileState({...fileState,modified:false,savedAt:Date.now()})}}/></ConfigContext.Provider>}
window.__versions={actions,changed:()=>{hash='other'},historyFailed:()=>{historyFailed=true},logout:()=>{signedIn=false;listeners.forEach(fn=>fn(false))},
language:value=>setLanguage(value),localEdit:async()=>HighTexDB.getInstance().chapters.put({id:'local-one.1',content:[{type:'paragraph',content:[{type:'text',text:'New fixture edit'}]}]}),fileSaved:()=>setFileState({...fileState,modified:false,savedAt:Date.now()})};
createRoot(document.getElementById('root')).render(<Fixture/>);`;
let browser: { close(): Promise<void> } | undefined;
let screenshot: (() => Promise<unknown>) | undefined;
let dev: Awaited<ReturnType<typeof createServer>> | undefined;
const deadline = setTimeout(() => process.exit(1), 120000);
try {
  dev = await createServer({
    root: desktopRoot,
    configFile: false,
    cacheDir: path.join(artifacts, "vite-cache"),
    logLevel: "error",
    plugins: [
      react(),
      tailwind(),
      {
        name: "document-versions-ui",
        resolveId: (id) => (id === "/__versions.tsx" ? id : undefined),
        load: (id) => (id === "/__versions.tsx" ? entry : undefined),
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url !== "/") return next();
            const html = await server.transformIndexHtml(
              "/",
              '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/__versions.tsx"></script></body></html>',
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
    executablePath:
      values["chrome-path"] ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    userDataDir: path.join(artifacts, "chrome"),
  });
  browser = chrome;
  const page = await chrome.newPage();
  page.setDefaultTimeout(20000);
  await page.setViewport({ width: 960, height: 1100 });
  screenshot = () =>
    page.screenshot({
      path: path.join(artifacts, "failed-summary.png"),
      fullPage: true,
    });
  page.on("pageerror", (error: Error) => {
    report.errors.push(error.message);
    save();
  });
  await page.goto(`http://127.0.0.1:${address.port}/`);
  const text = () =>
    page.$eval(
      "[data-document-version-summary]",
      (element: HTMLElement) => element.textContent ?? "",
    );
  const untilText = (value: string) => {
    report.lastExpectedText = value;
    save();
    return page.waitForFunction(
      (needle: string) =>
        document
          .querySelector("[data-document-version-summary]")
          ?.textContent?.includes(needle),
      {},
      value,
    );
  };
  const click = async (label: string) => {
    await page.waitForFunction(
      (value: string) =>
        [
          ...document.querySelectorAll<HTMLButtonElement>(
            "[data-document-version-summary] button",
          ),
        ].some((item) => item.textContent === value && !item.disabled),
      {},
      label,
    );
    await page.evaluate(
      (value: string) =>
        [
          ...document.querySelectorAll<HTMLButtonElement>(
            "[data-document-version-summary] button",
          ),
        ]
          .find((item) => item.textContent === value && !item.disabled)!
          .click(),
      label,
    );
  };
  await untilText("#newest-two");
  assert.ok((await text()).includes("Isi editor saat ini belum dibandingkan"));
  assert.ok(!(await text()).includes("#older-one"));
  await click("Periksa simpan lokal");
  await untilText("telah dikonfirmasi tersimpan");
  await page.evaluate(() =>
    (
      window as unknown as { __versions: { localEdit(): void } }
    ).__versions.localEdit(),
  );
  await untilText("belum diperiksa dari ringkasan ini");
  await click("Simpan");
  await untilText("Sesuai dengan versi tersimpan");
  step(
    "ID summary separates local confirmation, file save and remote receipts; edits invalidate local confirmation; one latest receipt per recipient",
  );
  await page.evaluate(() =>
    (
      window as unknown as { __versions: { changed(): void } }
    ).__versions.changed(),
  );
  await click("Muat ulang cloud dan pengajuan");
  await untilText("Versi cloud telah berubah");
  await page.setOfflineMode(true);
  await untilText("Sedang offline");
  assert.ok(!(await text()).includes("#newest-one"));
  await page.setOfflineMode(false);
  await untilText("#newest-one");
  step(
    "Changed cloud is explicit; offline discards checked remote state and reconnect rechecks it",
  );
  await page.evaluate(() =>
    (
      window as unknown as { __versions: { historyFailed(): void } }
    ).__versions.historyFailed(),
  );
  await click("Muat ulang cloud dan pengajuan");
  await untilText("Riwayat pengajuan belum terkonfirmasi");
  assert.ok(!(await text()).includes("Belum ada pengajuan tercatat"));
  await click("Buka workspace cloud");
  await click("Buka pengajuan");
  assert.deepEqual(
    await page.evaluate(
      () =>
        (window as unknown as { __versions: { actions: string[] } }).__versions
          .actions,
    ),
    ["cloud", "submissions"],
  );
  step(
    "History failure stays unknown; workspace actions call the two allowed navigation targets",
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({
    path: path.join(artifacts, "summary-phone-id.png"),
    fullPage: true,
  });
  await page.evaluate(() =>
    (
      window as unknown as { __versions: { language(value: string): void } }
    ).__versions.language("en"),
  );
  await untilText("Storage and versions");
  await page.screenshot({
    path: path.join(artifacts, "summary-phone-en.png"),
    fullPage: true,
  });
  await page.evaluate(() =>
    (
      window as unknown as { __versions: { logout(): void } }
    ).__versions.logout(),
  );
  await untilText("Cloud status has not been checked");
  assert.ok(!(await text()).includes("Pembimbing Satu"));
  assert.deepEqual(report.errors, []);
  step(
    "390px view has no horizontal overflow; live ID/EN switch works; logout clears the prior account's receipts",
  );
  report.complete = true;
  save();
  console.log("PASS document version UI; artifacts:", artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unexpected summary UI failure";
  save();
  console.error("FAIL version UI:", report.failure, "Artifacts:", artifacts);
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await browser?.close();
  await dev?.close();
}
