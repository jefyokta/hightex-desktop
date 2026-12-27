// Isolated UI and native HTML-to-PDF-to-ZIP integration. No real account/data.
const { app, BrowserWindow, ipcMain } = require("electron");
const { mkdtempSync, writeFileSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const ts = require("typescript");
const { execFileSync } = require("node:child_process");
const { PDFDocument } = require("pdf-lib");
const { zipSync, unzipSync } = require("fflate");
const profile = mkdtempSync(path.join(os.tmpdir(), "hightex-forms-html-"));
app.setPath("userData", profile);
app.commandLine.appendSwitch("disable-gpu");
app.on("window-all-closed", () => {});
let vite, server, win;
setTimeout(() => {
  console.error("Integration deadline exceeded");
  app.exit(1);
}, 180000).unref();
const fixture = `<!doctype html><html><body style="margin:0"><main id="root"></main><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter,Routes,Route} from 'react-router-dom';import {AppLayout} from '/src/layouts/app-layout.tsx';import {UserContext} from '/src/context/user-context.tsx';import {AuthModalProvider} from '/src/context/auth-modal-context.tsx';import {TooltipProvider} from '/src/components/ui/tooltip.tsx';import {Forms} from '/src/pages/forms.tsx';import {ConfirmProvider} from '/src/context/confrim-context.tsx';import {HighTexDB} from '/src/editor/storage/hightex-db.ts';import {documentFormData,defaultSelection} from '/src/forms/model.ts';import '/src/App.css';import '/src/css/workspace.css';
import {setCurrentLanguage} from '/src/utils/lang.ts';setCurrentLanguage('id');
window.config={get:()=>({language:'id'})};window.hightex={};window.workspaces={state:async()=>({activeId:'fixture',profiles:[{id:'fixture',name:'Fixture',type:'cloud'}]}),onChange:()=>()=>{}};window.profile={get:async()=>({name:'Student A',nim:'123456',cv:'',isCloud:true})};
const db=HighTexDB.getInstance();await db.open();
const doc={id:'doc-a',title:'Implementasi _machine learning_ untuk klasifikasi',altTitle:'',category:'1',keywords:{indonesian:[],english:[]},profile:{name:'Student A',nim:'123456',advisorName:'Advisor One',advisorNip:'NIP-A',secondAdvisor:{name:'Advisor Two',nip:'NIP-B'},cv:'',committee:{chair:{id:'chair',name:'Chair Person',nip:'NIP-C'},examiner1:{id:'examiner-1',name:'Examiner One',nip:'NIP-E1'},examiner2:{id:'examiner-2',name:'Examiner Two',nip:'NIP-E2'}}},config:{kaprodi:{name:'Head Person',nip:'NIP-H'},consentDate:new Date(2026,10,2),validityDate:new Date(2026,10,3)}};
window.profile.get=async()=>({...((await db.documents.get('doc-a')).profile),isCloud:true});
const legacy={...doc,id:'legacy',title:'Legacy document',profile:undefined,config:{}};
const kp={...doc,id:'kp',title:'Laporan _internship_ KP',profile:{...doc.profile,advisorName:'KP Advisor'},config:{intern:{validity:new Date(2026,10,2)}}};
await db.documents.bulkPut([doc,legacy,kp]);window.db=db;window.original=JSON.stringify(await db.documents.toArray());
localStorage.setItem('hightex:forms:v1:doc-a',JSON.stringify({version:1,stage:'proposal',internId:'kp',choices:{},inputs:{proposal:{eventPlace:'Ruang Lama A',city:'Kota Bersama',scores:{'TA02:advisor1':['100']},minutesComment:'INJECTED COMMENT',revisions:{advisor1:{changes:'INJECTED REVISION',comment:'INJECTED COMMENT'}}}}}));
localStorage.setItem('hightex:forms:v1:legacy',JSON.stringify({version:2,stage:'proposal',inputs:{proposal:{eventPlace:'Ruang Lama B',city:'Kota Bersama'}}}));window.legacyDrafts=[localStorage.getItem('hightex:forms:v1:doc-a'),localStorage.getItem('hightex:forms:v1:legacy')];
window.fixtureInput=stage=>({documentId:doc.id,stage,data:documentFormData(doc,kp,stage),selection:defaultSelection(stage)});
createRoot(document.querySelector('#root')).render(React.createElement(UserContext.Provider,{value:{user:false,refresh:async()=>{}}},React.createElement(AuthModalProvider,null,React.createElement(ConfirmProvider,null,React.createElement(TooltipProvider,null,React.createElement(MemoryRouter,{initialEntries:['/dashboard/forms']},React.createElement(Routes,null,React.createElement(Route,{element:React.createElement(AppLayout)},React.createElement(Route,{path:'/dashboard/forms',element:React.createElement(Forms)})))))))));
</script></body></html>`;
const printHTML = `<!doctype html><html><body><main id="root"></main><script type="module">import React from 'react';import {createRoot} from 'react-dom/client';import {FormsPrint} from '/src/pages/forms-print.tsx';createRoot(document.querySelector('#root')).render(React.createElement(React.StrictMode,null,React.createElement(FormsPrint)));</script></body></html>`;
const preload = path.join(profile, "preload.cjs");
writeFileSync(
  preload,
  `const{contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('formPrint',{export:input=>ipcRenderer.invoke('forms:archive:export',input),init:r=>ipcRenderer.invoke('forms:init:'+r),ready:(r,i)=>ipcRenderer.send('forms:ready',r,i),error:(r,m)=>ipcRenderer.send('forms:error',r,m),onNext:(r,cb)=>{const ch='forms:next:'+r;const fn=(_,i)=>cb(i);ipcRenderer.on(ch,fn);return()=>ipcRenderer.removeListener(ch,fn)}});`,
);
const execute = async (code) => {
  let timer;
  try {
    return await Promise.race([
      win.webContents.executeJavaScript(`(async()=>{${code}})()`),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              Error("Renderer evaluation timed out: " + code.slice(0, 240)),
            ),
          30000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};
async function until(code, timeout = 60000) {
  const end = Date.now() + timeout;
  while (!(await execute(`return Boolean(${code})`))) {
    if (Date.now() > end) throw Error("Timed out: " + code);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}
async function chooseDocument(title) {
  await execute("document.querySelector('#forms-document').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))");
  await until("document.querySelectorAll('[role=option]').length===4");
  await execute(`Array.from(document.querySelectorAll('[role=option]')).find(item => item.textContent === ${JSON.stringify(title)}).click()`);
  await until("!document.querySelector('[role=listbox]')");
}
async function chooseTimeZone(stage, label) {
  const selector = `#forms-field-${stage}-eventTimeZone`;
  await execute(`document.querySelector('${selector}').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))`);
  await until("document.querySelectorAll('[role=option]').length===4");
  await execute(`Array.from(document.querySelectorAll('[role=option]')).find(item => item.textContent === ${JSON.stringify(label)}).click()`);
  await until(`!document.querySelector('[role=listbox]') && document.querySelector('${selector}').textContent === ${JSON.stringify(label)}`);
}
async function setValue(selector, value) {
  await execute(
    `const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing field');const p=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));`,
  );
}
async function click(selector) {
  await execute(`document.querySelector(${JSON.stringify(selector)}).click()`);
}
function load(file, modules) {
  const sandbox = {
    exports: {},
    require: (name) => {
      if (!(name in modules)) throw Error("Unexpected import " + name);
      return modules[name];
    },
    setTimeout,
    clearTimeout,
    Intl,
    Date,
    console,
  };
  vm.runInNewContext(
    ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    }).outputText,
    sandbox,
  );
  return sandbox.exports;
}
app
  .whenReady()
  .then(async () => {
    console.log("START", profile);
    const { createServer: createVite } = await import("vite");
    const react = (await import("@vitejs/plugin-react")).default;
    const tailwind = (await import("@tailwindcss/vite")).default;
    vite = await createVite({
      configFile: false,
      root: path.resolve(__dirname, "../.."),
      cacheDir: path.join(profile, "vite"),
      plugins: [react(), tailwind()],
      resolve: { alias: { "@": path.resolve(__dirname, "../../src") } },
      server: { middlewareMode: true, hmr: false },
      logLevel: "error",
    });
    server = createServer(async (req, res) => {
      const pathname = new URL(req.url, "http://local").pathname;
      if (pathname === "/fixture" || pathname === "/forms/print") {
        res.setHeader("Content-Type", "text/html");
        res.end(
          await vite.transformIndexHtml(
            req.url,
            pathname === "/fixture" ? fixture : printHTML,
          ),
        );
      } else
        vite.middlewares(req, res, () => {
          res.statusCode = 404;
          res.end();
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    console.log("SERVER", origin);
    const model = load(path.resolve(__dirname, "../../src/forms/model.ts"), {
      "./guidance": load(path.resolve(__dirname, "../../src/forms/guidance.ts"), {}),
      "../utils/author-profile": load(
        path.resolve(__dirname, "../../src/utils/author-profile.ts"),
        {},
      ),
    });
    const { FormArchiveService } = load(
      path.resolve(__dirname, "../../electron/service/form-archive-service.ts"),
      {
        electron: {
          BrowserWindow,
          ipcMain,
          dialog: {
            showSaveDialog: async () => ({
              canceled: false,
              filePath: path.join(profile, "forms.zip"),
            }),
          },
        },
        "node:crypto": require("node:crypto"),
        "node:fs/promises": require("node:fs/promises"),
        "node:path": require("node:path"),
        fflate: { zipSync },
        "../main/application": {
          Application: {
            instance: {
              preloadEntry: preload,
              resolveRendererUrl: (route) => origin + route,
            },
          },
        },
        "./config-service": {
          ConfigService: {
            get: () => ({
              export: { saveFolder: profile, exportTimeout: 120000 },
            }),
          },
        },
        "../../src/forms/model": model,
      },
    );
    const service = new FormArchiveService();
    ipcMain.handle("forms:archive:export", (_, input) => service.export(input));
    app.on("browser-window-created", (_, w) =>
      w.webContents.on("console-message", (event) => {
        if (event.level === "error") console.error("RENDERER:", event.message);
      }),
    );
    win = new BrowserWindow({
      show: false,
      width: 1440,
      height: 1100,
      webPreferences: {
        preload,
        contextIsolation: true,
        backgroundThrottling: false,
      },
    });
    await win.loadURL(origin + "/fixture");
    console.log("FIXTURE loaded");
    await until(
      "document.querySelector('#forms-document:not(:disabled)')",
    );
    await until("document.querySelector('[data-form-data-panel]')");
    assert.equal(
      await execute("return document.querySelector('#forms-document').value"),
      "",
    );
    assert.equal(
      await execute(
        "return Boolean(document.querySelector('[data-form-field=\"gpa\"] input') && document.querySelector('[data-form-field=\"proposal.eventPlace\"] input') && !document.querySelector('[data-form-field=\"defense.eventPlace\"] input'))",
      ),
      true,
      "Shared data and only the selected stage are available before choosing a document",
    );
    await setValue('[data-form-field="gpa"] input', "3,75");
    await setValue('[data-form-field="credits"] input', "120");
    await execute(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Sidang Akhir').click()",
    );
    await until(
      "document.querySelector('[data-form-field=\"defense.eventTime\"] input') && !document.querySelector('[data-form-field=\"proposal.eventTime\"]') && !document.querySelector('[data-form-field=\"gpa\"]')",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[data-form-field=\"defense.eventDate\"] input').required",
      ),
      false,
      "Schedule dates remain optional",
    );
    await setValue('[data-form-field="defense.eventTime"] input', "14:30");
    await chooseTimeZone("defense", "WIT");
    assert.equal(
      await execute(
        "return JSON.parse(localStorage.getItem('hightex:forms:workspace:v1')).values['defense.eventTime']",
      ),
      "14:30",
    );
    await execute(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Seminar Proposal').click()",
    );
    await until(
      "document.querySelector('[data-form-field=\"proposal.eventTime\"] input') && !document.querySelector('[data-form-field=\"defense.eventTime\"]')",
    );
    assert.equal(
      await execute(
        "return JSON.parse(localStorage.getItem('hightex:forms:workspace:v1')).stage",
      ),
      "proposal",
      "Returning to proposal restores the proposal output stage",
    );
    await execute(`
      const session = { sessionId: "session", accountId: "12", serverUrl: "fixture" };
      const items = Array.from({length: 7}, (_, i) => ({
        id: String(i + 1), documentId: "server", ownerId:"12", recipientId:"24",
        recipientRoles:{primary_advisor:"Pembimbing I"}, recipientName:"Advisor One",
        status:"reviewed", reviewedAt:"2026-09-0"+(i+1)+" 08:00:00",
        guidanceCard: i ? {stage:"proposal", chapters:"Bab I", summary:"Perjelas metode "+i} : null,
      }));
      window.hightex.cloud = {context:async()=>session, binding:async()=>({...session, localDocumentId:"doc-a", serverDocumentId:"server"})};
      window.hightex.submission = {context:async()=>({ok:true,data:session}), history:async()=>({ok:true, data:{session,documentId:"server",ownerId:"12",items}})};
    `);
    await chooseDocument("Implementasi machine learning untuk klasifikasi");
    console.log("DOCUMENT selected");
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Advisor One.')",
    );
    console.log("PREVIEW loaded");
    await click('[data-view-form="B2"]');
    await until("document.querySelector('iframe')?.contentDocument?.querySelector('.form-guidance')");
    const checked = selector => execute("return document.querySelector("+JSON.stringify(selector)+").getAttribute('aria-checked')");
    assert.equal(await checked('[data-guidance-auto]'), "true");
    assert.equal(await checked('[data-include-form=B2]'), "true");
    await until("document.querySelector('iframe')?.contentDocument?.querySelectorAll('.form-guidance').length===2", 15000);
    await until("document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Perjelas metode 6')");
    await execute("document.querySelector('#forms-package').scrollIntoView({block:'start',behavior:'instant'});await new Promise(r=>setTimeout(r,500))");
    writeFileSync(path.join(profile,"b2-history.png"), (await win.webContents.capturePage()).toPNG());
    const historyTrigger = '.forms-choice:has([data-view-form=B2]) [data-slot=collapsible-trigger]';
    const historyOpen = () => execute(`return document.querySelector('${historyTrigger}').getAttribute('aria-expanded')`);
    assert.equal(await historyOpen(), "false");
    await click(historyTrigger);
    await until("document.querySelector('.forms-choice:has([data-view-form=B2])').innerText.includes('Perjelas metode 6')", 3000);
    assert.equal(await historyOpen(), "true");
    await click(historyTrigger);
    await until("!document.querySelector('.forms-choice:has([data-view-form=B2])').innerText.includes('Perjelas metode 6')", 3000);
    assert.equal(await historyOpen(), "false");
    await click('[data-guidance-period]');
    await until("document.querySelector('[data-period=from]') && !document.querySelector('iframe')");
    await setValue('[data-period=from]', '2026-09-03');
    await setValue('[data-period=to]', '2026-09-04');
    await until("document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Perjelas metode 3')");
    assert.equal(await execute("return document.querySelector('iframe').contentDocument.body.innerText.includes('Perjelas metode 4')"), false);
    if (process.argv.includes("--guidance-history-only")) {
      console.log("PASS: B2 history opens, closes and filters by period.");
      return;
    }
    await click('[data-guidance-period]');
    await click('[data-include-form=B1]');
    assert.equal(await checked('[data-form-group=B]'), "mixed");
    assert.equal(await checked('[data-form-group=TA]'), "true");
    await click('[data-form-group=B]');
    assert.equal(await checked('[data-include-form=B1]'), "true");
    await click('[data-form-group=TA]');
    assert.equal(await checked('[data-include-form=TA07]'), "false");
    await click('[data-view-form=TA07]');
    assert.equal(await checked('[data-include-form=TA07]'), "false", "Previewing a form does not add it to the ZIP");
    await click('[data-select-all]');
    assert.equal(await checked('[data-form-group=TA]'), "true");
    await click('[data-select-all]');
    assert.equal(await checked('[data-form-group=B]'), "false");
    assert.equal(await execute("return !!document.querySelector('[data-guidance-auto]')"), false);
    await click('[data-select-all]');
    await click('[data-view-form=B2]');
    await until("document.querySelector('iframe')?.contentDocument?.querySelectorAll('.form-guidance').length===2");
    const card = await execute("return window.fixtureInput('proposal')");
    card.selection = [{ code: "B2" }];
    card.guidance = [{
      recipient: "advisor1", recipientId: "24", name: "Advisor One",
      rows: Array.from({ length: 13 }, (_, index) => ({
        number: index + 1, date: "2026-09-01", chapters: index ? "I" : "",
        summary: index ? "Masukan" + index : "",
      })),
    }];
    const cards = unzipSync(await service.generate(card));
    const filename = "B2-Pembimbing-I-24.pdf";
    assert.equal((await PDFDocument.load(cards[filename])).getPageCount(), 3);
    writeFileSync(path.join(profile, filename), cards[filename]);
    const printed = execFileSync("pdftotext", [path.join(profile, filename), "-"], { encoding: "utf8" });
    assert.equal(printed.match(/Masukan\d+/g)?.length, 12);
    assert.equal(printed.match(/01\/09\/2026/g)?.length, 13);
    assert.equal((await PDFDocument.load(cards["B2-Pembimbing-II.pdf"])).getPageCount(), 1);
    card.guidance[0].rows = [{number:1, chapters:"Bab I", date:"2026-09-02",
      summary: Array.from({length:80}, (_, i) => "Line" + (i + 1)).join("\n")}];
    const longCard = unzipSync(await service.generate(card))[filename];
    assert((await PDFDocument.load(longCard)).getPageCount() > 1);
    writeFileSync(path.join(profile, "long-card.pdf"), longCard);
    const longText = execFileSync("pdftotext", [path.join(profile, "long-card.pdf"), "-"], { encoding:"utf8" });
    assert.deepEqual(longText.match(/Line\d+/g), card.guidance[0].rows[0].summary.split("\n"));
    console.log("B2: checked automatic history, 13 rows, blank second advisor and long continuation");
    await click('[data-guidance-auto]');
    await until("document.querySelector('iframe')?.contentDocument?.querySelectorAll('[data-faculty-blank=guidance-comment]').length===6");
    await click('[data-view-form="TA07"]');
    await until("document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('BERITA ACARA')");
    assert.equal(
      await execute(
        "return document.querySelector('#forms-field-title em')?.textContent",
      ),
      "machine learning",
      "Document title preserves parsed italic formatting",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[data-form-field=\"internTitle\"] em')?.textContent",
      ),
      "internship",
      "Automatically loaded internship titles also preserve italic formatting",
    );
    assert.equal(
      await execute(
        'return Boolean(document.querySelector(\'[data-form-field="title"] input,[data-form-field="title"] textarea\'))',
      ),
      false,
      "Source title is displayed as text, not an input",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[data-form-field=\"title\"]').classList.contains('sm:col-span-2')",
      ),
      true,
      "Long titles use the full summary width",
    );
    assert.equal(
      await execute(
        "return Boolean(document.querySelector('[data-form-data-panel] .lucide-lock-keyhole'))",
      ),
      false,
    );
    assert.equal(
      await execute(
        "return document.querySelector('button[type=submit]').disabled",
      ),
      true,
      "Conflicting legacy values must be resolved before export",
    );
    await execute(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Lewati nilai yang berbeda').click()",
    );
    await until(
      "!document.body.innerText.includes('Pilih isian dari draft lama yang berbeda')",
    );
    await setValue('[data-form-field="gpa"] input', "5");
    await until(
      "document.querySelector('[data-form-field=\"gpa\"] input').getAttribute('aria-invalid')==='true' && document.querySelector('button[type=submit]').disabled && !document.querySelector('iframe')",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[data-form-package-review]').textContent.includes('IPK')",
      ),
      true,
      "Package review catches invalid B1 data even while TA07 is selected",
    );
    await execute(
      "[...document.querySelectorAll('[data-form-data-review] button')].find(button=>button.textContent.includes('IPK')).click()",
    );
    await until("document.activeElement===document.querySelector('[data-form-field=\"gpa\"] input')", 3000);
    await setValue('[data-form-field="gpa"] input', "3,75");
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('BERITA ACARA')",
    );
    await until(
      "!document.querySelector('[data-form-preview] [role=status]') && document.querySelector('iframe')?.contentDocument?.images.length===1",
    );
    await execute(
      "window.dataFieldIds=[...document.querySelectorAll('[data-form-field]')].map(field=>field.dataset.formField)",
    );
    writeFileSync(
      path.join(profile, "all-form-data.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    assert.equal(
      await execute(
        "return JSON.parse(localStorage.getItem('hightex:forms:workspace:v1')).values.city",
      ),
      "Kota Bersama",
    );
    assert.equal(
      await execute(
        `const doc=document.querySelector('iframe').contentDocument;return doc.querySelectorAll('img').length===1 && doc.querySelector('img').src.includes('logo-uin')`,
      ),
      true,
      "Only the UIN logo may be an image",
    );
    assert.equal(
      await execute(
        `const doc=document.querySelector('iframe').contentDocument;return !doc.querySelector('svg,canvas,object,embed,.forms-original-text,[data-form-field]') && doc.querySelectorAll('table').length>=2`,
      ),
      true,
      "Forms must be authored HTML tables, not converted PDF fragments",
    );
    assert.equal(
      await execute(
        `return document.querySelector('iframe').contentDocument.querySelector('.form-title-value em').textContent`,
      ),
      "machine learning",
    );
    assert.equal(
      await execute(
        `const text=document.querySelector('iframe').contentDocument.body.innerText;return ['NIP-C','NIP-E1','NIP-E2'].every(nip=>text.includes(nip))`,
      ),
      true,
      "Committee NIPs must come directly from the document profile",
    );
    assert.equal(
      await execute(
        `return [...document.querySelector('iframe').contentDocument.querySelectorAll('[data-faculty-blank]')].every(node=>!node.textContent.trim())`,
      ),
      true,
    );
    assert.equal(
      await execute(
        "return [...document.querySelectorAll('input[type=text],input[type=date],input[type=time],textarea')].filter(e=>!e.closest('details:not([open])') && e.checkVisibility()).length",
      ),
      await execute(
        "return document.querySelectorAll('[data-form-data-panel] input,[data-form-data-panel] textarea').length",
      ),
      "All form data is visible in the central panel",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[aria-label=\"Nama mahasiswa\"]').tagName==='P'",
      ),
      true,
    );
    assert.equal(
      await execute(
        "return [...document.querySelectorAll('input,textarea')].some(e=>/Perbaikan|Komentar|Nilai|Keputusan/.test(e.getAttribute('aria-label')||''))",
      ),
      false,
    );
    await until("!document.querySelector('[data-form-preview] [role=status]')");
    console.log("PROFILE NIPs verified");
    await execute(`
      window.longMinutes=window.fixtureInput('proposal');
      window.longMinutes.selection=[{code:'TA07'}];
      Object.assign(window.longMinutes.data.people.chair,{name:'Prof. Dr. Muhammad Abdullah Hidayat, S.Kom., M.Kom.',nip:'197801012003121001'});
      Object.assign(window.longMinutes.data.people.examiner1,{name:'Dr. Siti Nur Aisyah Rahmawati, S.Kom., M.T.',nip:'198201022005012002'});
      Object.assign(window.longMinutes.data.people.examiner2,{name:'Dr. Budi Santoso, M.Kom.',nip:'198303032006041003'});
      Object.assign(window.longMinutes.data.people.advisor1,{name:'Dr. Muhammad Rizky Pratama Wijayakusuma, S.Kom., M.Kom.',nip:'198404042007101004'});
      Object.assign(window.longMinutes.data.people.advisor2,{name:'Prof. Dr. Nurul Hikmah Putri Maharani, S.Kom., M.Sc.',nip:'198505052008122005'});
      window.beforeLongMinutes=await window.db.documents.get('doc-a');
      const people=window.longMinutes.data.people;
      await window.db.documents.update('doc-a',{
        profile:{...window.beforeLongMinutes.profile,advisorName:people.advisor1.name,advisorNip:people.advisor1.nip,secondAdvisor:{...people.advisor2},committee:{chair:{...people.chair},examiner1:{...people.examiner1},examiner2:{...people.examiner2}}}
      });
      window.dispatchEvent(new Event("focus"));
    `);
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Wijayakusuma')",
    );
    console.log("LONG NAMES rendered");
    assert.equal(
      await execute(`
      const doc=document.querySelector('iframe').contentDocument;await doc.fonts.ready;
      const names=[...doc.querySelectorAll('.form-minutes-signatures .form-sign-name')];
      const nips=[...doc.querySelectorAll('.form-minutes-signatures .form-sign-nip')];
      const aligned=(nodes,edge)=>Math.max(...nodes.map(node=>node.getBoundingClientRect()[edge]))-Math.min(...nodes.map(node=>node.getBoundingClientRect()[edge]))<1;
      return names.length===6 && aligned(names.slice(0,3),'bottom') && aligned(names.slice(3),'bottom') && aligned(nips.slice(0,3),'top') && aligned(nips.slice(3),'top') && names.every(node=>node.scrollWidth<=node.clientWidth+1);
    `),
      true,
      "TA07 long names and NIPs must align across each signature row",
    );
    // A fitted single sheet may have spare space. Exercise scroll limits at full width.
    await click('[data-form-preview] button:last-child');
    await until("document.querySelector('[data-fit=width]') && (()=>{const el=document.querySelector('iframe').contentDocument.querySelector('#forms-render');return el.scrollHeight>el.clientHeight})()", 3000);
    await execute(`
      const frame=document.querySelector('iframe');const doc=frame.contentDocument;const viewport=doc.querySelector('#forms-render');
      const workspace=document.querySelector('#workspace-content');
      workspace.scrollTo({top:workspace.scrollHeight,behavior:"instant"});
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      viewport.scrollTo({top:viewport.scrollHeight,behavior:"instant"});
    `);
    assert.equal(
      await execute(`
      const frame=document.querySelector('iframe');const doc=frame.contentDocument;const viewport=doc.querySelector('#forms-render');const paper=doc.querySelector('.forms-paper');const workspace=document.querySelector('#workspace-content');
      const gap=viewport.getBoundingClientRect().bottom-paper.getBoundingClientRect().bottom;
      return getComputedStyle(workspace).overscrollBehaviorY==='none' && doc.defaultView.getComputedStyle(viewport).overscrollBehaviorY==='none' && Math.abs(workspace.scrollTop-(workspace.scrollHeight-workspace.clientHeight))<=1 && doc.scrollingElement.scrollHeight<=doc.scrollingElement.clientHeight+1 && document.scrollingElement.scrollHeight<=innerHeight+1 && gap>=-1 && gap<24;
    `),
      true,
      "Workspace and preview scrolling must stop at their actual bottom edges",
    );
    await execute(
      `await window.db.documents.put(window.beforeLongMinutes);window.dispatchEvent(new Event("focus"));document.querySelector('#workspace-content').scrollTop=0`,
    );
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Advisor One.')",
    );
    await execute(
      `const buttons=[...document.querySelectorAll('button')];buttons.find(button=>button.textContent.trim()==='Sidang Akhir').click()`,
    );
    await until("document.querySelector('[data-view-form=TA10]')");
    assert.equal(await execute("return document.querySelector('#forms-field-defense-eventTimeZone').textContent"), "WIT");
    assert.equal(await checked("[data-guidance-auto]"), "true", "Defense enables automatic B2 independently");
    await setValue(
      '[data-form-field="defense.eventPlace"] input',
      "Ruang Sidang",
    );
    assert.equal(
      await execute(
        "return !!document.querySelector('[data-view-form=B0],[data-view-form=B1]')",
      ),
      false,
      "B0/B1 must not appear for defense",
    );
    await execute(
      `const buttons=[...document.querySelectorAll('button')];buttons.find(button=>button.textContent.trim()==='Seminar Proposal').click()`,
    );
    await until(
      "document.querySelector('[data-view-form=B0]') && document.querySelector('[data-view-form=B1]')",
    );
    assert.equal(await checked("[data-guidance-auto]"), "false", "Remember blank proposal cards");
    await click('[data-view-form="B3"]');
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('BUKTI PERBAIKAN')",
    );
    assert.deepEqual(
      await execute(
        "return [...document.querySelectorAll('[data-form-field]')].map(field=>field.dataset.formField)",
      ),
      await execute("return window.dataFieldIds"),
      "Choosing another form only changes the preview, never the available inputs",
    );
    assert.equal(
      await execute(
        "return document.querySelectorAll('[data-form-data-panel] textarea').length",
      ),
      0,
    );
    await click('[data-view-form="TA07"]');
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('BERITA ACARA')",
    );
    await setValue(
      '[data-form-field="proposal.eventPlace"] input',
      "Ruang Lokal",
    );
    await setValue('[data-form-field="proposal.eventTime"] input', "09:00");
    const checkTime = expected => until(
      `Array.from(document.querySelector('iframe')?.contentDocument?.querySelectorAll('.form-detail-value') ?? []).some(el => el.textContent === ${JSON.stringify(expected)})`,
      10000,
    );
    await checkTime("09:00 WIB");
    await chooseTimeZone("proposal", "Tanpa zona");
    await checkTime("09:00");
    await chooseTimeZone("proposal", "WITA");
    await checkTime("09:00 WITA");
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Ruang Lokal')",
    );
    writeFileSync(
      path.join(profile, "desktop.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    await click("button[type=submit]");
    console.log("ZIP export requested");
    await until("document.body.innerText.includes('ZIP tersimpan:')", 120000);
    const archive = unzipSync(readFileSync(path.join(profile, "forms.zip")));
    const expected = model.buildFormFiles(
      await execute("return window.fixtureInput('proposal')"),
    );
    assert.equal(Object.keys(archive).length, expected.length);
    for (const file of expected) {
      assert(archive[file.filename], file.filename);
      const pdf = await PDFDocument.load(archive[file.filename]);
      assert.equal(
        pdf.getPageCount(),
        file.pages,
        file.filename + " page count",
      );
      const size = pdf.getPage(0).getSize();
      assert(Math.abs(size.width - (file.code === "B1" ? 596.52 : 596.04)) < 1);
      assert(Math.abs(size.height - 936) < 1);
      writeFileSync(path.join(profile, file.filename), archive[file.filename]);
      if (["TA01", "TA07", "TA08"].includes(file.code)) {
        const printed = execFileSync("pdftotext", [path.join(profile, file.filename), "-"], { encoding: "utf8" });
        assert.match(printed, /09:00\s+WITA/, file.filename);
      }
    }
    const text = execFileSync(
      "/opt/homebrew/bin/pdftotext",
      [path.join(profile, "TA-07.pdf"), "-"],
      { encoding: "utf8" },
    );
    for (const expected of [
      "Student A",
      "Advisor One.",
      "Chair Person.",
      "Ruang Lokal",
      "machine learning",
    ])
      assert(
        text.replace(/\s/g, "").includes(expected.replace(/\s/g, "")),
        expected,
      );
    assert(!text.includes("INJECTED"));
    assert(!text.includes("_machine learning_"));
    const b3 = execFileSync(
      "/opt/homebrew/bin/pdftotext",
      [path.join(profile, "B3-Pembimbing-I.pdf"), "-"],
      { encoding: "utf8" },
    );
    assert(!b3.includes("INJECTED"));
    assert.equal(
      await execute(
        "return JSON.stringify(await window.db.documents.toArray())===window.original",
      ),
      true,
      "Form UI must not mutate documents",
    );
    await execute(
      "await window.db.documents.update('doc-a',{profile:{...(await window.db.documents.get('doc-a')).profile,advisorName:'Advisor Updated',committee:{...(await window.db.documents.get('doc-a')).profile.committee,examiner1:{name:'Examiner Updated',nip:'NIP-E1-UPDATED'}}}});window.dispatchEvent(new Event('focus'))",
    );
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Advisor Updated.') && document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Examiner Updated.')",
    );
    await chooseDocument("Legacy document");
    await until(
      "document.querySelector('[aria-label=\"Nama mahasiswa\"]')?.textContent==='Student A'",
    );
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Legacy document')",
    );
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Ruang Lokal')",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[data-form-field=\"proposal.eventPlace\"] input').value",
      ),
      "Ruang Lokal",
      "Shared proposal input survives switching documents",
    );
    assert.equal(
      await execute(
        "return document.querySelector('[aria-label=\"Nama mahasiswa\"]').tagName==='P'",
      ),
      true,
    );
    await chooseDocument("Implementasi machine learning untuk klasifikasi");
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Ruang Lokal')",
    );
    await execute(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Sidang Akhir').click()",
    );
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Ruang Sidang')",
    );
    await execute(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Seminar Proposal').click()",
    );
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Ruang Lokal')",
    );
    assert.deepEqual(
      await execute(
        "return [localStorage.getItem('hightex:forms:v1:doc-a'),localStorage.getItem('hightex:forms:v1:legacy')]",
      ),
      await execute("return window.legacyDrafts"),
      "Migration never overwrites old drafts",
    );
    await click('[data-guidance-auto]');
    await until("document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Perjelas metode 6')");
    await execute("document.querySelector('#forms-package').scrollIntoView({block:'start',behavior:'instant'});await new Promise(r=>setTimeout(r,500))");
    writeFileSync(path.join(profile, "form-picker.png"), (await win.webContents.capturePage()).toPNG());
    await win.setSize(500, 950);
    await execute("document.querySelector('#forms-package').scrollIntoView({block:'start',behavior:'instant'})");
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(
      await execute("return document.documentElement.scrollWidth<=innerWidth"),
      true,
    );
    writeFileSync(
      path.join(profile, "mobile.png"),
      (await win.webContents.capturePage()).toPNG(),
    );
    await execute("window.hightex.cloud.binding=async()=>null");
    await chooseDocument("Legacy document");
    await until("document.body.innerText.includes('Dokumen belum terhubung ke Cloud')");
    assert.equal(await execute("return document.querySelector('button[type=submit]').disabled"), false,
      "An unlinked document can still export a blank B2");
    const longMinutes = await service.generate(
      await execute("return window.longMinutes"),
    );
    const longFiles = unzipSync(longMinutes);
    writeFileSync(
      path.join(profile, "ta07-long-names.pdf"),
      longFiles["TA-07.pdf"],
    );
    assert.equal(
      (await PDFDocument.load(longFiles["TA-07.pdf"])).getPageCount(),
      1,
      "Long names must still fit one TA07 page",
    );
    const defense = await service.generate(
      await execute("return window.fixtureInput('defense')"),
    );
    const defenseFiles = unzipSync(defense);
    assert(defenseFiles["TA-10.pdf"]);
    assert(!defenseFiles["B0.pdf"]);
    assert(!defenseFiles["B1.pdf"]);
    assert(!defenseFiles["TA-09.pdf"]);
    writeFileSync(path.join(profile, "defense.zip"), defense);
    await win.loadURL(origin + "/fixture");
    await until("document.querySelector('#forms-document')");
    await chooseDocument("Legacy document");
    await until(
      "document.querySelector('iframe')?.contentDocument?.body?.innerText?.includes('Ruang Lokal')",
    );
    await execute(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Reset isian').click()",
    );
    await until("document.querySelector('[role=dialog]')");
    await execute(
      "[...document.querySelectorAll('[role=dialog] button')].find(button=>button.textContent.trim()==='Konfirmasi').click()",
    );
    await until(
      "Object.keys(JSON.parse(localStorage.getItem('hightex:forms:workspace:v1')).values).length===0",
    );
    assert.equal(
      await execute("return !!localStorage.getItem('hightex:forms:v1:doc-a')"),
      true,
    );
    console.log(
      "PASS: one complete data panel before document selection; only the chosen stage visible; optional dates; package-wide missing/invalid review and direct field focus; form selection only changes preview; shared data across documents/reload; migration/reset; native PDF/ZIP output; source preservation; responsive layout.",
    );
    console.log("Artifacts:", profile);
  })
  .catch(async (error) => {
    console.error(error);
    if (win)
      console.error(
        await execute("return document.body.innerText.slice(-1800)").catch(
          () => "",
        ),
      );
    process.exitCode = 1;
  })
  .finally(async () => {
    win?.destroy();
    server?.closeAllConnections();
    await vite?.close();
    await new Promise((resolve) =>
      server ? server.close(resolve) : resolve(),
    );
    app.exit(process.exitCode ?? 0);
  });
