// Opt-in: env -u ELECTRON_RUN_AS_NODE electron tests/integration/workspace-ui.cjs
// Uses an isolated profile, fixture documents and IPC stubs; no real accounts or files.
const { app, BrowserWindow } = require("electron");
const { createServer } = require("node:http");
const { mkdtempSync, readFileSync, writeFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { strFromU8, strToU8, unzipSync, zipSync } = require("fflate");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { assertGuideVisuals } = require("./guide-visual-assertions.cjs");
const { categoryFixtureFiles } = require("../helpers/category-archive.cjs");
const profile = mkdtempSync(path.join(os.tmpdir(), "hightex-workspace-"));
app.setPath("userData", profile);
let vite, server, win;
const pickerOnly = Boolean(process.env.HIGHTEX_CATEGORY_PICKER_ONLY);
const pickerArchives = new Map();
const pickerFormats = pickerOnly ? ["1.1.0", "1.2.0"].map((resourceVersion, index) => {
  const files = categoryFixtureFiles();
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  const format = JSON.parse(strFromU8(files["format.json"]));
  const { categoryId } = manifest;
  const name = index === 0 ? "Pedoman KP" : "Pedoman KP Revisi";
  const variant = "intern";
  const academicScope = {
    slug: "si-uin-suska",
    institution: "UIN Sultan Syarif Kasim Riau",
    studyProgram: "Sistem Informasi",
  };
  files["manifest.json"] = strToU8(JSON.stringify({ ...manifest, resourceVersion }));
  files["format.json"] = strToU8(JSON.stringify({ ...format, name, variant, academicScope }));
  const archive = zipSync(files);
  const digest = createHash("sha256").update(archive).digest("hex");
  pickerArchives.set(digest, archive);
  return { category: { id: categoryId, name, variant, academicScope }, current: { identity: { categoryId, resourceVersion, digest }, bundled: false } };
}) : [];
const html = `<!doctype html><html><body style="margin:0"><main id="root"></main><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createMemoryRouter,RouterProvider,MemoryRouter,Routes,Route,useNavigate} from 'react-router-dom';
import {AppLayout} from '/src/layouts/app-layout.tsx';
import {Dashboard} from '/src/pages/local.tsx';
import {Citation} from '/src/pages/citation.tsx';
import {Splitter} from '/src/pages/splitter.tsx';
import {Forms} from '/src/pages/forms.tsx';
import {Settings} from '/src/pages/settings.tsx';
import {Categories} from '/src/pages/categories.tsx';
import {Profile} from '/src/pages/profile.tsx';
import {Lecturers} from '/src/pages/lecturers.tsx';
import {RemoteDocuments} from '/src/pages/remote.tsx';
import {ConfirmProvider} from '/src/context/confrim-context.tsx';
import {ConfigContextProvider} from '/src/context/config-context.tsx';
import {MultiSelectProvider} from '/src/context/multi-select-context.tsx';
import {UserContext} from '/src/context/user-context.tsx';
import {AuthModalProvider} from '/src/context/auth-modal-context.tsx';
import {TooltipProvider} from '/src/components/ui/tooltip.tsx';
import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
import {emptyAuthorProfile} from '/src/utils/document-profile.ts';
import {Toaster} from 'sonner';
import {GUIDE_RELEASES} from '/src/data/ui-guides.ts';
window.release130=GUIDE_RELEASES.find(release=>release.version==='1.3.0');GUIDE_RELEASES.splice(1);window.restoreRelease130=()=>GUIDE_RELEASES.splice(1,GUIDE_RELEASES.length-1,window.release130);
window.addRelease=()=>GUIDE_RELEASES.push({version:'1.3.0',guides:[{...GUIDE_RELEASES[0].guides[0],id:'fixture-1-3-0',name:'guide.features.formatting.name',revision:1,steps:[GUIDE_RELEASES[0].guides[0].steps[0],GUIDE_RELEASES[0].guides[3].steps[0]]},{...GUIDE_RELEASES[0].guides[1],id:'fixture-second',name:'guide.features.chapterTree.name',revision:1}]});
window.workspaceGuides=GUIDE_RELEASES[0].guides.filter(guide=>guide.scope==='workspace');
window.workspaceSeen=Object.fromEntries(window.workspaceGuides.map(guide=>[guide.id,guide.revision]));
import '/src/App.css';
const listeners=new Set();let config={language:'id',theme:'light',export:{saveDialog:true,saveFolder:''},zotero:{enabled:false}};
window.config={get:()=>config,ready:async()=>config,onChange:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},set:async patch=>{config={...config,...patch};listeners.forEach(fn=>fn(config));return config}};
window.changeLanguage=language=>window.config.set({language});window.changeTheme=theme=>{document.documentElement.classList.toggle('dark',theme==='dark')};
window.workspaces={
  state:async()=>({activeId:'local',migrationComplete:true,profiles:[{id:'local',name:'Local',type:'local'}]}),
  onChange:()=>()=>{},
};
window.application={setProfileDraftBusy:async()=>{}};
window.profileSaves=0;window.profile={get:async()=>({...emptyAuthorProfile(),name:'Penulis',nim:'123'}),set:async()=>{window.profileSaves++},picture:async()=>false};
window.opened=[];window.editor={open:async(id)=>{window.opened.push(id)},has:async()=>false};
window.pdf=[];window.exports=[];window.cancelExport=false;
window.ipcRenderer={invoke:async(channel,...args)=>{if(channel==='hightex:export'){window.exports.push(args[1]);return {canceled:window.cancelExport}}return []}};
window.hightex={version:async()=>'1.3.0',categories:async()=>[{id:1,name:'Skripsi',variant:'thesis',chapters:[{chapter:'1',title:'Pendahuluan'}]},{id:2,name:'Proposal',variant:'proposal',chapters:[{chapter:'1',title:'Pendahuluan'}]}]};
window.editorPDFExperimental={
  onProgress:()=>()=>{},
  export:async snapshot=>{window.pdf.push([snapshot.documentId, snapshot.pages]);return null},
};
window.hightex.lecturers={list:async()=>({data:[]})};
window.categoryUpdates=0;window.categoryUpdateFails=false;window.categoryRelease='1.0.0';window.categoryAdvertised=false;
window.hightex.refreshCategories=async()=>{window.categoryUpdates++;if(window.categoryUpdateFails)throw Error('Offline');window.categoryAdvertised=true;return{directory:true,formats:true}};
window.hightex.categoryFormats=async()=>[
 {category:{id:1,name:'Skripsi',variant:'thesis'},createdAt:'2024-01-12T00:00:00Z',directoryUpdatedAt:'2025-06-09T00:00:00Z',current:${Boolean(process.env.HIGHTEX_SETTINGS_ONLY)}?{identity:{categoryId:1,resourceVersion:window.categoryRelease,digest:'a'.repeat(64)},bundled:window.categoryRelease==='1.0.0',downloadedAt:window.categoryRelease==='1.0.0'?undefined:'2026-12-10T11:31:00Z',publishedAt:window.categoryRelease==='1.0.0'?undefined:'2026-12-09T11:31:00Z'}:undefined,update:window.categoryAdvertised&&window.categoryRelease==='1.0.0'?{categoryId:1,resourceVersion:'1.1.0',digest:'a'.repeat(64),publishedAt:'2026-12-09T11:31:00Z'}:undefined},
 {category:{id:2,name:'Proposal',variant:'proposal'},current:${Boolean(process.env.HIGHTEX_SETTINGS_ONLY)}?{identity:{categoryId:2,resourceVersion:'1.0.0',digest:'b'.repeat(64)},bundled:true}:undefined},
];
if (${pickerOnly}) {
 const pickerFormats=${JSON.stringify(pickerFormats)};
 let selected=0;
 const onCategoryChange=new Set();
 window.hightex.categoryFormats=async()=>[pickerFormats[selected],{category:{id:2,name:'Proposal',variant:'proposal'}}];
 window.hightex.categoryPackage=async (digest,identity)=>({identity,bytes:new Uint8Array(await(await fetch('/picker-hxc/'+digest)).arrayBuffer())});
 window.hightex.onCategoriesChanged=callback=>{onCategoryChange.add(callback);return()=>onCategoryChange.delete(callback)};
 window.useNextPickerFormat=()=>{selected=1;onCategoryChange.forEach(callback=>callback())};
}
const categoryProgressListeners=new Set();
window.hightex.onCategoryPackageProgress=callback=>{categoryProgressListeners.add(callback);return()=>categoryProgressListeners.delete(callback)};
window.hightex.updateCategoryFormat=async(id,digest)=>{
 if(id!==1||digest!=='a'.repeat(64))throw Error('Unexpected format selection');
 if (${Boolean(process.env.HIGHTEX_SETTINGS_ONLY)}) {
   const identity={categoryId:id,resourceVersion:'1.1.0',digest};
   categoryProgressListeners.forEach(callback=>callback({identity,percent:37}));
   await new Promise(resolve=>{window.verifyCategoryUpload=resolve});
   categoryProgressListeners.forEach(callback=>callback({identity,verifying:true}));
   await new Promise(resolve=>{window.finishCategoryUpload=resolve});
 }
 window.categoryRelease='1.1.0';
};
window.installation={time:'2026-01-01T00:00:00.000Z',firstInstalled:false,installedVersion:'1.2.0',currentVersion:'1.2.0',previousVersion:'1.2.0',versionChanged:false,seenGuides:{...window.workspaceSeen}};
window.formExports=0;window.hightex.forms={export:async()=>{window.formExports++;return null}};
window.hightex.onboarding={status:async()=>structuredClone(window.installation),acknowledge:async guides=>{for(const guide of guides)window.installation.seenGuides[guide.id]=Math.max(window.installation.seenGuides[guide.id]??0,guide.revision);return structuredClone(window.installation)}};
window.licenseSources=[];window.file={getPath:async()=>'/fixture.hightex',openExternal:async url=>{window.licenseSources.push(url)}};
const db=HighTexDB.getInstance();await db.open();window.db=db;
const titles=['Analisis kebutuhan sistem informasi akademik','Perancangan pengalaman pengguna perpustakaan digital','Evaluasi kualitas layanan administrasi kampus','Sistem rekomendasi buku dengan _collaborative filtering_','Analisis sentimen ulasan pengguna aplikasi','Penerapan machine learning untuk klasifikasi dokumen','Model pengelolaan arsip digital perguruan tinggi','Perancangan sistem informasi layanan mahasiswa berbasis web'];
await db.documents.bulkPut(titles.map((title,index)=>({id:'doc'+index,title,altTitle:index===0?'Academic information systems':'',category:index%2?'2':'1',updatedAt:new Date(2026,9,index+1),keywords:{indonesian:index===2?['_aksesibilitas_']:[],english:[]},config:{},profile:{...emptyAuthorProfile(),name:'Penulis',nim:'123',cv:'original cv'}})));
await db.chapters.put({id:'doc7.1',content:[{type:'heading',attrs:{id:'fixture-head',level:1},content:[{type:'text',text:'Pendahuluan'}]},{type:'paragraph',content:[{type:'text',text:'Contoh'}]}]});
await db.cite.clear();await db.cite.put({key:'example',bib:'@book{example,title={Research methods},author={Jane Doe},year={2026}}'});
const update=db.updateDocumentDraft.bind(db);window.failSave=false;db.updateDocumentDraft=async(...args)=>{if(window.failSave)throw Error('Fixture save failure');return update(...args)};
function Probe(){window.navigate=useNavigate();return null}
const root=createRoot(document.getElementById('root'));let mountId=0;let router;
window.mountWorkspace=()=>{
  router?.dispose();
  router=createMemoryRouter([{
    element:React.createElement(AppLayout),
    children:[
      {path:'/dashboard',Component:Dashboard},
      {path:'/dashboard/projects/local',Component:Dashboard},
      {path:'/dashboard/citation',Component:Citation},
      {path:'/dashboard/splitter',Component:Splitter},
      {path:'/dashboard/forms',Component:Forms},
      {path:'/profile',Component:Profile},
      {path:'/dashboard/lecturers',Component:Lecturers},
      {path:'/settings',Component:Settings},
      {path:'/dashboard/categories',Component:Categories},
      {path:'/dashboard/projects/cloud',Component:RemoteDocuments},
    ],
  }],{initialEntries:['/dashboard']});
  window.navigate=to=>router.navigate(to);
  root.render(React.createElement(ConfigContextProvider,null,React.createElement(UserContext.Provider,{key:++mountId,value:{user:false,refresh:async()=>{}}},React.createElement(AuthModalProvider,null,React.createElement(TooltipProvider,null,React.createElement(MultiSelectProvider,null,React.createElement(ConfirmProvider,null,React.createElement(RouterProvider,{router}),React.createElement(Toaster))))))));
};
if (${Boolean(process.env.HIGHTEX_SETTINGS_ONLY)}) {
 root.render(React.createElement(ConfigContextProvider,null,
   React.createElement(MemoryRouter,{initialEntries:['/settings']},
     React.createElement(Probe),
       React.createElement('div',{id:'workspace-content',className:'h-dvh overflow-auto'},
         React.createElement('div',{className:'mx-auto max-w-5xl space-y-6 p-5'},React.createElement(Routes,null,
           React.createElement(Route,{path:'/settings',element:React.createElement(Settings)}),
           React.createElement(Route,{path:'/dashboard/categories',element:React.createElement(Categories)})))))));
} else if (${pickerOnly}) {
 const {mountCategoryDashboard}=await import('/tests/helpers/category-dashboard.tsx');
 mountCategoryDashboard();
} else window.mountWorkspace();
</script></body></html>`;
const execute = (code) =>
  win.webContents
    .executeJavaScript(`(async()=>await eval(${JSON.stringify(code)}))()`)
    .catch((error) => {
      throw new Error(`Evaluation failed: ${code}`, { cause: error });
    });
async function until(code) {
  const deadline = Date.now() + 20000;
  while (!(await execute(`(async()=>Boolean(await (${code})))()`))) {
    if (Date.now() > deadline) throw Error("Timed out: " + code);
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
}
async function remountWorkspace() {
  // The previous router can still show the same five documents until React commits.
  await execute(
    "window.previousWorkspace=document.getElementById('workspace-content');window.mountWorkspace()",
  );
  await until(
    `!window.previousWorkspace.isConnected && document.querySelectorAll('[data-document-id]').length===5`,
  );
}
const clickText = (text) =>
  execute(
    `(()=>{const item=Array.from(document.querySelectorAll('button,[role=menuitem]')).find(item=>item.textContent.trim()===${JSON.stringify(text)} && !item.closest('[data-state=closed]'));if(!item)throw Error('Missing action '+${JSON.stringify(text)});item.click()})()`,
  );
const advanceGuide = async (step, next = "Berikutnya") => {
  await until(
    `Array.from(document.querySelectorAll('[data-tour-panel] button:enabled')).some(button=>button.textContent.trim()===${JSON.stringify(next)})`,
  );
  await clickText(next);
  await until(
    `document.querySelector('[data-tour-panel][data-tour-step="${step}"]') && document.querySelector('[data-tour-highlight]')`,
  );
};
const chooseFilter = async (selector, label) => {
  await execute(`document.querySelector('${selector}').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))`);
  const option = `Array.from(document.querySelectorAll('[role=option]')).find(item => item.textContent.startsWith(${JSON.stringify(label)}))`;
  await until(option);
  await execute(`${option}.click()`);
  await until("!document.querySelector('[role=listbox]')");
};
const setValue = (selector, value) =>
  execute(
    `(()=>{const input=document.querySelector(${JSON.stringify(selector)});if(!input)throw Error('Missing field '+${JSON.stringify(selector)});const prototype=input.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:input.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,${JSON.stringify(value)});input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`,
  );
const menu = async (id) => {
  await until(`!document.querySelector('[role=menu][data-state=open]')`);
  await execute(
    `(()=>{const trigger=document.querySelector('[data-document-id="${id}"] button[aria-haspopup=menu]');trigger.focus();trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));})()`,
  );
  await until(`document.querySelector('[role=menu][data-state=open]')!==null`);
};
const rows = () =>
  execute(
    `Array.from(document.querySelectorAll('[data-document-id]')).map(item=>item.dataset.documentId)`,
  );
const closeDialog = () => until(`!document.querySelector('[role=dialog]')`);
async function checkSplitter() {
  const { PDFDocument } = require("pdf-lib");
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 6; i++) pdf.addPage([400 + i, 600]);
  const invalid = Array.from(await pdf.save());
  const payload = {
    kind: "editor-document-experimental", pages: 6,
    sections: ["cover", "1", "2", "3", "4", "5"].map((id, i) => ({ id, firstPage: i + 1, pages: 1 })),
  };
  pdf.setSubject(JSON.stringify(payload));
  const bytes = Array.from(await pdf.save());
  await execute(`(async () => {
    const {HighTexDB} = await import('/src/editor/storage/hightex-db.ts');
    const load = HighTexDB.getMainDocuments;
    HighTexDB.getMainDocuments = async () => {
      HighTexDB.getMainDocuments = load;
      throw Error("Fixture local list unavailable");
    };
    await window.navigate('/dashboard/splitter');
  })()`);
  await until("document.querySelectorAll('.split-workflow input[type=file]').length===4");
  await execute(`(async()=>{
    const {setSplitterFile}=await import('/tests/helpers/splitter-ui.tsx');
    window.pickSheet=(i,valid=true)=>setSplitterFile(i,valid?${JSON.stringify(bytes)}:${JSON.stringify(invalid)},'HighTex-'+i+'-signed.pdf','.split-workflow');
    window.file.save=async(name,data)=>{window.savedZip={name,bytes:Array.from(data)};return '/fixture/'+name};
    window.file.showInFolder=async path=>{window.revealed=path};
  })()`);
  const start = "document.querySelector('[data-split-start]')";
  assert.ok(await execute(start + ".disabled"));
  await execute("window.pickSheet(0,false);document.querySelector('#main-hightex').click()");
  await until("document.querySelector('.split-workflow .workspace-notice button')");
  await execute("document.querySelector('.split-workflow .workspace-notice button').click()");
  await until("document.querySelector('#split-document')");
  await chooseFilter("#split-document", "Analisis kebutuhan");
  await until("document.querySelector('#split-document').textContent.includes('Analisis kebutuhan')");
  await execute("document.querySelector('#main-pdf').click()");
  await until("document.querySelector('.split-workflow').textContent.includes('HighTex-0-signed.pdf')");
  for (const index of [1, 2, 3]) await execute(`window.pickSheet(${index})`);
  await until(start + "?.disabled===false");
  await execute("document.querySelector('#main-hightex').click()");
  await until("document.querySelector('#split-document')?.textContent.includes('Analisis kebutuhan')");
  assert.equal(await execute(start + ".disabled"), false);
  await execute("document.querySelector('#main-pdf').click()");
  await until("document.querySelectorAll('.split-file button').length===4");
  await execute("document.querySelector('.split-file button').click()");
  await until(start + "?.disabled===true");
  await execute("window.pickSheet(0,false)");
  await until(start + "?.disabled===false");
  await execute(start + ".click()");
  await until("document.querySelector('.split-workflow [role=alert]')?.textContent.includes('HighTex')");
  assert.equal(await execute("!!window.savedZip"), false);
  await execute("window.pickSheet(0)");
  await until("!document.querySelector('.split-workflow [role=alert]')");
  // Hold the first file read open so cancellation is deterministic even on a fast machine.
  await execute(`(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function() {
      File.prototype.arrayBuffer = read;
      return new Promise(resolve => {window.finishSplitRead=()=>resolve(read.call(this))});
    };
  })()`);
  await execute(start + ".click()");
  await until("window.finishSplitRead && document.querySelector('[data-split-cancel]:enabled')");
  assert.ok(await execute("document.querySelector('#main-hightex').matches(':disabled')"));
  await execute("document.querySelector('[data-split-cancel]').click()");
  await until(start + "?.disabled===false");
  await execute("window.finishSplitRead()");
  await screenshot("split-ready");
  assert.equal(await execute("!!window.savedZip"), false);
  await execute(start + ".click()");
  await until("document.querySelector('[data-split-result]')?.textContent.includes('/fixture/splitted.zip')");
  const zip = await execute("window.savedZip");
  assert.equal(zip.name, "splitted.zip");
  const files = unzipSync(Uint8Array.from(zip.bytes));
  assert.deepEqual(Object.keys(files).sort(), ["original.pdf", "payload.json", "private.pdf", "public.pdf"]);
  assert.deepEqual(JSON.parse(strFromU8(files["payload.json"])), payload);
  for (const [name, widths] of Object.entries({
    original: [400,401,402,403,404,405], public: [400,400,400,400,401,402,403,405], private: [404],
  })) {
    const output = await PDFDocument.load(files[name + ".pdf"]);
    assert.deepEqual(output.getPages().map(page => page.getWidth()), widths);
  }
  await execute("document.querySelector('[data-split-result] button').click()");
  await until("window.revealed==='/fixture/splitted.zip'");
  win.setContentSize(420, 780);
  await execute("window.changeTheme('dark');window.changeLanguage('en')");
  await until(start + "?.textContent.includes('Create ZIP')");
  await execute("document.querySelector('[data-split-result]').scrollIntoView()");
  await screenshot("split-narrow");
  assert.ok(await execute("Array.from(document.querySelectorAll('#workspace-content,.split-workflow')).every(el=>el.scrollWidth<=el.clientWidth)"));
}

const screenshot = async (name) => {
  await execute(
    "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
  );
  await new Promise((resolve) => setTimeout(resolve, 150));
  writeFileSync(
    path.join(profile, name + ".png"),
    (await win.webContents.capturePage()).toPNG(),
  );
};
app
  .whenReady()
  .then(async () => {
    const { createServer: createVite } = await import("vite");
    const { default: react } = await import("@vitejs/plugin-react");
    const { default: tailwind } = await import("@tailwindcss/vite");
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
      if (req.url === "/") {
        res.setHeader("Content-Type", "text/html");
        res.end(await vite.transformIndexHtml("/", html));
      } else if (pickerOnly && req.url?.startsWith("/picker-hxc/")) {
        const archive = pickerArchives.get(req.url.slice("/picker-hxc/".length));
        res.statusCode = archive ? 200 : 404;
        res.end(archive);
      } else
        vite.middlewares(req, res, () => {
          res.statusCode = 404;
          res.end();
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    win = new BrowserWindow({
      show: false,
      width: 1360,
      height: 940,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    win.webContents.on("console-message", (event) => {
      if (event.level === "error") console.error(event.message);
    });
    await win.loadURL("http://127.0.0.1:" + server.address().port + "/");
    if (pickerOnly) {
      await until(`document.querySelectorAll('[data-document-id]').length===8`);
      await clickText("Dokumen baru");
      await until(`document.querySelector('[data-document-dialog] [role=combobox]')`);
      const picker = `document.querySelector('[data-document-dialog] [role=combobox]').textContent`;
      assert.match(await execute(picker), /Pedoman KP · Kerja Praktek · Sistem Informasi/);
      await setValue("[role=dialog] textarea", "Draf format terpilih");
      await execute("window.useNextPickerFormat()");
      assert.match(await execute(picker), /^Pedoman KP ·/);
      await clickText("Buat & mulai menulis");
      await closeDialog();
      const saved = await execute(`db.documents.get(window.opened.at(-1)).then(doc=>doc.categoryFormat)`);
      assert.deepEqual(saved, pickerFormats[0].current.identity);
      await clickText("Dokumen baru");
      await until(`document.querySelector('[data-document-dialog] [role=combobox]')`);
      assert.match(await execute(picker), /^Pedoman KP Revisi ·/);
      console.log("PASS: HXC picker uses package metadata and pins the revision selected when opened.");
      return;
    }
    if (process.env.HIGHTEX_SETTINGS_ONLY) {
      await until(`document.querySelector('#settings-categories a')`);
      await execute("document.fonts.ready");
      const activeSettingsLink = `document.querySelector('a[aria-current="location"]')?.hash`;
      await execute(`document.querySelector('#settings-editor').scrollIntoView()`);
      await until(`${activeSettingsLink}==='#settings-editor'`);
      await execute(`document.querySelector('a[href$="#settings-categories"]').click()`);
      await until(`${activeSettingsLink}==='#settings-categories'`);
      await execute(`document.querySelector('#settings-categories a').click()`);
      const categoryRow = id => `[data-category-id="${id}"]`;
      const openCategoryDocuments = async id => {
        await execute(`document.querySelector('${categoryRow(id)} [data-tour=category-documents]').click()`);
        await until(`document.querySelector('[data-category-documents][data-state=open]')`);
      };
      const closeCategoryDocuments = async () => {
        await execute(`document.querySelector('[data-category-documents] [data-slot=dialog-close]').click()`);
        await until(`!document.querySelector('[data-category-documents]')`);
      };
      await until(`document.querySelectorAll('[data-category-page] [data-category-id]').length === 2`);
      assert.ok(await execute(`document.querySelector('[data-category-page]').textContent.includes('Bawaan · 1.0.0')`));
      assert.ok(await execute(`document.querySelector('[data-category-page] time[datetime="2024-01-12T00:00:00.000Z"]')`));
      await until(`document.querySelector('${categoryRow(1)} [data-tour=category-documents]').textContent.includes('4 dokumen')`);
      const firstDoc = "Analisis kebutuhan sistem informasi akademik";
      const proposalDoc = "Perancangan pengalaman pengguna perpustakaan digital";
      assert.equal(await execute(`document.querySelector('[data-category-page]').textContent.includes(${JSON.stringify(firstDoc)})`), false);
      await openCategoryDocuments(1);
      const modalContains = title => `document.querySelector('[data-category-documents]').textContent.includes(${JSON.stringify(title)})`;
      assert.ok(await execute(modalContains(firstDoc)));
      assert.equal(await execute(modalContains(proposalDoc)), false);
      await clickText(firstDoc);
      assert.deepEqual(await execute("window.opened"), ["doc0"]);
      await closeCategoryDocuments();
      await openCategoryDocuments(2);
      assert.ok(await execute(modalContains(proposalDoc)));
      assert.equal(await execute(modalContains(firstDoc)), false);
      await closeCategoryDocuments();
      await execute("window.categoryUpdateFails=true");
      await clickText("Periksa pembaruan");
      await until(`document.querySelector('[data-category-page] [role=alert]')`);
      await execute("window.categoryUpdateFails=false");
      await clickText("Periksa pembaruan");
      await until(`document.querySelector('[aria-label="Perbarui Skripsi ke 1.1.0"]')`);
      await screenshot("categories");
      await execute(`document.querySelector('[aria-label="Perbarui Skripsi ke 1.1.0"]').click()`);
      await until(`document.querySelector('[data-category-page] progress')?.value===37`);
      await screenshot("categories-download");
      await execute("window.verifyCategoryUpload()");
      await until(`document.querySelector('[data-category-page]').textContent.includes('Memeriksa paket format 1.1.0…')`);
      await execute("window.finishCategoryUpload()");
      await until(`document.querySelector('[data-category-page]').textContent.includes('Terpasang · 1.1.0')`);
      assert.ok(await execute(`document.querySelector('[data-category-page] time[datetime="2026-12-10T11:31:00.000Z"]')`));
      await execute(`db.documents.update('doc1', { category: '1' })`);
      await until(`document.querySelector('${categoryRow(1)} [data-tour=category-documents]').textContent.includes('5 dokumen')`);
      win.setContentSize(710, 570);
      await execute(`document.querySelector('${categoryRow(2)} [data-tour=category-details]').click()`);
      await until(`document.querySelector('${categoryRow(2)} [aria-current=true]') && document.querySelector('#category-name').textContent === 'Proposal'`);
      await execute(`document.querySelector('${categoryRow(2)} [data-tour=category-details]').click()`);
      assert.equal(await execute(`document.querySelector('#category-name').textContent`), "Proposal");
      assert.ok(await execute(`document.querySelector('${categoryRow(2)}').textContent.includes('3 dokumen')`));
      await screenshot("categories-narrow");
      win.setContentSize(1360, 940);
      await execute(`window.navigate('/settings')`);
      await until(`document.querySelector('[data-zotero-guide-trigger]')`);
      assert.equal(await execute(`!!document.querySelector('img[src="/enabling-zotero-apis.png"]')`), false);
      win.setContentSize(710, 570);
      const settingsPicker = 'nav select';
      await until(`document.querySelector('${settingsPicker}').getBoundingClientRect().height>0`);
      await setValue(settingsPicker, "settings-zotero");
      await until(`document.querySelector('${settingsPicker}').value==='settings-zotero'`);
      assert.ok(await execute(`document.querySelector('#settings-zotero').getBoundingClientRect().top>=document.querySelector('${settingsPicker}').getBoundingClientRect().bottom`));
      await execute(`document.querySelector('[data-zotero-guide-trigger]').click()`);
      await until(`document.querySelector('[data-zotero-guide] img')?.naturalWidth > 0`);
      assert.ok(await execute(`(()=>{const rect=document.querySelector('[data-zotero-guide]').getBoundingClientRect();return rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=12&&rect.right<=innerWidth-12})()`));
      await screenshot("settings-zotero-guide");
      win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
      await until(`!document.querySelector('[data-zotero-guide]')`);
      assert.ok(await execute(`document.activeElement===document.querySelector('[data-zotero-guide-trigger]')`));
      console.log("PASS: category page, matching documents and timestamps, offline and install states, and responsive Zotero guide. Screenshots: " + profile);
      return;
    }
    await until(`document.querySelectorAll('[data-document-id]').length===8`);
    await execute("document.fonts.ready");
    if (process.env.HIGHTEX_SPLITTER_ONLY) {
      await checkSplitter();
      console.log("PASS: splitter source selection, validation, output PDFs, ZIP and reveal. Screenshots: " + profile);
      return;
    }
    await screenshot("workspace-desktop");
    assert.ok(await execute(`(() => {
      const row = document.querySelector('[data-document-id]');
      const box = row.getBoundingClientRect();
      return !!document.elementFromPoint(box.left + 9, box.top + box.height / 2)?.closest('.workspace-document-title');
    })()`), "Pressing the document icon opens the same document as its title");
    const shortcut = () => execute(`window.dispatchEvent(new KeyboardEvent("keydown",{key:"k",metaKey:true,ctrlKey:true,cancelable:true}))`);
    const quickInput = ".workspace-quick input";
    const press = key => execute(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:${JSON.stringify(key)},bubbles:true,cancelable:true}))`);
    await press("/");
    await until(`document.activeElement.matches('[data-tour=document-search]')`);
    await setValue("input[type=search]", "arsip");
    await until(`document.querySelectorAll('[data-document-id]').length===1`);
    await shortcut();
    await until(`document.activeElement.matches('${quickInput}')`);
    assert.equal(await execute(`document.querySelector('.workspace-quick [data-value="/dashboard/projects/cloud"]')`), null);
    await screenshot("workspace-quick");
    await setValue(quickInput, "Academic information");
    await until(`document.querySelector('.workspace-quick [aria-selected=true]')?.dataset.value==='doc-doc0'`);
    await press("Enter");
    await closeDialog();
    await until(`window.opened.at(-1)==="doc0" && document.activeElement.matches('[data-tour=document-search]')`);
    assert.equal(await execute("document.activeElement.value"), "arsip");
    await press("Escape");
    await until(`document.querySelectorAll('[data-document-id]').length===8`);
    await execute(`document.querySelector('.workspace-quick-trigger').click()`);
    await until(`document.activeElement.matches('${quickInput}')`);
    await setValue(quickInput, "tema");
    await until(`document.querySelector('.workspace-quick [aria-selected=true]')?.dataset.value==='settings-appearance'`);
    await press("Enter");
    await closeDialog();
    await until(`document.querySelector('#settings-theme')`);
    await screenshot("workspace-appearance");
    await execute(`document.querySelector('#settings-theme button:nth-child(2)').click()`);
    await until(`window.config.get().theme==='dark'`);
    await execute(`window.config.set({theme:"light"});window.navigate('/dashboard')`);
    await until(`document.querySelectorAll('[data-document-id]').length===8`);
    assert.ok(await execute(`!document.querySelector('button[aria-controls="workspace-rail"]')`));
    assert.equal(await execute(`getComputedStyle(document.querySelector('#workspace-rail nav').parentElement).scrollbarWidth`), "none");
    await until("document.querySelector('#workspace-rail').clientWidth >= 224");
    assert.equal(await execute(`document.querySelectorAll('[data-tour=document-filters] [role=combobox]').length`), 2);
    assert.equal(
      await execute(
        `document.querySelector('[data-document-id=doc3] em').textContent`,
      ),
      "collaborative filtering",
    );
    assert.equal(
      await execute(`document.querySelector('aside em').textContent`),
      "collaborative filtering",
    );
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('.workspace')).backgroundColor`,
      ),
      await execute(
        `getComputedStyle(document.querySelector('#workspace-content')).backgroundColor`,
      ),
    );

    assert.deepEqual(await rows(), [
      "doc7",
      "doc6",
      "doc5",
      "doc4",
      "doc3",
      "doc2",
      "doc1",
      "doc0",
    ]);
    const titlesFirst =
      "Perancangan sistem informasi layanan mahasiswa berbasis web";
    assert.equal(
      await execute(`document.querySelector('aside button[title]').title`),
      titlesFirst,
    );
    assert.equal(
      await execute(
        `document.querySelector('aside [aria-current=page]').textContent.trim()`,
      ),
      "Dokumen lokal",
    );
    await execute(
      `document.querySelector('[data-document-id=doc7] .workspace-document-title').click()`,
    );
    assert.equal(await execute("window.opened.at(-1)"), "doc7");
    await execute(`db.documents.get("doc0").then(doc=>db.documents.put({...doc,id:"revision",parentId:doc.id,branchName:"Revisi dosen"}))`);
    await setValue("input[type=search]", "Revisi dosen");
    await until("document.body.innerText.includes('Buka versi “Revisi dosen”')");
    await clickText("Buka versi “Revisi dosen”");
    assert.equal(await execute("window.opened.at(-1)"), "revision");
    await clickText("Pilih dokumen");
    await execute("document.querySelector('[data-document-id=doc0] [role=checkbox]').click()");
    await setValue("input[type=search]", "buku");
    await until("document.body.innerText.includes('1 pilihan di luar hasil filter')");
    await clickText("Hapus");
    await until("document.querySelector('[data-confirm-action]')");
    const confirmation = await execute("document.querySelector('[role=dialog]').innerText");
    assert.match(confirmation, /Analisis kebutuhan sistem informasi akademik.*1 versi lokal/);
    assert.doesNotMatch(confirmation, /rekomendasi buku/);
    await clickText("Batal");
    await closeDialog();
    await execute("document.querySelector('[data-tour=document-selection] button[aria-label=Batal]').click()");
    await execute("db.documents.delete('revision')");
    await setValue("input[type=search]", "AKSESIBILITAS");
    await until(`document.querySelectorAll('[data-document-id]').length===1`);
    assert.deepEqual(await rows(), ["doc2"]);
    await setValue("input[type=search]", "zzzz");
    await until(
      `document.body.textContent.includes('Dokumen tidak ditemukan')`,
    );
    await clickText("Hapus filter");
    await until(`document.querySelectorAll('[data-document-id]').length===8`);
    await chooseFilter("[data-tour=document-category]", "Skripsi");
    assert.equal(
      await execute(
        `document.querySelector('[data-tour=document-category]').textContent`,
      ),
      "Skripsi · Tugas Akhir",
    );
    await until(`document.querySelectorAll('[data-document-id]').length===4`);
    await chooseFilter("[data-tour=document-sort]", "Judul A–Z");
    assert.deepEqual(await rows(), ["doc0", "doc4", "doc2", "doc6"]);
    await chooseFilter("[data-tour=document-category]", "Semua kategori");
    await chooseFilter("[data-tour=document-sort]", "Terakhir diperbarui");
    await menu("doc7");
    await until(`document.querySelector('[role=menu]')!==null`);
    await clickText("Ubah detail dokumen");
    await until(`document.querySelector('[role=dialog] textarea')!==null`);
    await setValue("[role=dialog] textarea", "Judul yang belum disimpan");
    await clickText("Batal");
    await until(
      `document.body.textContent.includes('Buang perubahan yang belum disimpan?')`,
    );
    await clickText("Lanjut mengedit");
    assert.equal(
      await execute(`document.querySelector('[role=dialog] textarea').value`),
      "Judul yang belum disimpan",
    );
    await clickText("Batal");
    await clickText("Buang perubahan");
    await closeDialog();
    assert.equal(
      await execute(`window.db.documents.get('doc7').then(doc=>doc.title)`),
      titlesFirst,
    );
    await menu("doc7");
    await clickText("Ubah detail dokumen");
    await until(`document.querySelector('[role=dialog] textarea')!==null`);
    await setValue("[role=dialog] textarea", "Judul baru tersimpan");
    await execute(
      `window.failSave=true;window.db.documents.get('doc7').then(doc=>window.db.documents.update('doc7',{profile:{...doc.profile,cv:'newer cv'}}))`,
    );
    await clickText("Simpan perubahan");
    await until(`document.querySelector('[role=dialog] [role=alert]')!==null`);
    assert.equal(
      await execute(`document.querySelector('[role=dialog] textarea').value`),
      "Judul baru tersimpan",
    );
    await execute("window.failSave=false");
    await clickText("Simpan perubahan");
    await closeDialog();
    await until(
      `document.querySelector('[data-document-id=doc7]').textContent.includes('Judul baru tersimpan')`,
    );
    assert.equal(
      await execute(
        `window.db.documents.get('doc7').then(doc=>doc.profile.cv)`,
      ),
      "newer cv",
    );
    await clickText("Dokumen baru");
    await until(`document.querySelector('[role=dialog] textarea')!==null`);
    assert.equal(
      await execute(
        `document.querySelector('[role=dialog] button[type=submit]').disabled`,
      ),
      true,
    );
    await setValue("[role=dialog] textarea", "Penelitian baru");
    await chooseFilter("[data-document-dialog] [role=combobox]", "Proposal");
    await clickText("Buat & mulai menulis");
    await closeDialog();
    await until(`document.querySelectorAll('[data-document-id]').length===9`);
    assert.equal(
      await execute(
        `window.db.documents.get(window.opened.at(-1)).then(doc=>doc.title)`,
      ),
      "Penelitian baru",
    );
    await menu("doc7");
    await clickText("Ekspor .hightex");
    await until("window.exports.length===1");
    await menu("doc7");
    await clickText("Ekspor PDF");
    await until("window.pdf.length===1");
    assert.equal(await execute("window.pdf[0][0]"), "doc7");
    assert.ok(await execute("window.pdf[0][1] > 0"));
    await menu("doc2");
    await clickText("Ubah detail dokumen");
    await until(`document.querySelector('[role=dialog] em')!==null`);
    assert.equal(
      await execute(`document.querySelector('[role=dialog] em').textContent`),
      "aksesibilitas",
    );
    await clickText("Batal");
    await closeDialog();
    await clickText("Pilih dokumen");
    await chooseFilter("[data-tour=document-category]", "Skripsi");
    await until(`document.querySelectorAll('[data-document-id]').length===4`);
    await execute(
      `document.querySelector('[data-document-id] [role=checkbox]').focus()`,
    );
    win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Space" });
    win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Space" });
    await until(
      `document.querySelector('[role=checkbox]').getAttribute('aria-checked')==='mixed'`,
    );
    assert.equal(
      await execute(
        `document.querySelector('[role=checkbox] .lucide-minus').getBoundingClientRect().width>0`,
      ),
      true,
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[role=checkbox]')).backgroundColor===getComputedStyle(document.querySelector('[data-document-id] [role=checkbox]')).backgroundColor`,
      ),
      true,
    );
    assert.equal(
      await execute(
        `getComputedStyle(document.querySelector('[role=checkbox] .lucide-check')).display`,
      ),
      "none",
    );
    await screenshot("workspace-checkboxes");
    await execute(`document.querySelector('[role=checkbox]').click()`);
    await until(
      `document.querySelectorAll('[data-document-id] [role=checkbox][aria-checked=true]').length===4`,
    );
    await clickText("Hapus");
    await until(`document.querySelector('[role=dialog]')!==null`);
    await clickText("Batal");
    await closeDialog();
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-document-id] [role=checkbox][aria-checked=true]').length`,
      ),
      4,
    );
    await clickText("Hapus");
    await until(`document.querySelector('[role=dialog]')!==null`);
    await execute(
      `Array.from(document.querySelectorAll('[role=dialog] button')).find(item=>item.textContent.trim()==='Hapus').click()`,
    );
    await closeDialog();
    await until("window.db.documents.count().then(count=>count===5)");
    await clickText("Hapus filter");
    await execute(`window.changeTheme('dark')`);
    await screenshot("workspace-dark");
    await execute(`window.changeLanguage('en')`);
    await until(`document.body.textContent.includes('Your documents')`);
    assert.equal(
      await execute(
        `document.querySelector('aside [aria-current=page]').textContent.trim()`,
      ),
      "Local documents",
    );
    await execute(`window.changeLanguage('id');window.changeTheme('light')`);
    win.setSize(540, 900);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await screenshot("workspace-mobile");
    assert.ok(
      await execute("document.documentElement.scrollWidth<=window.innerWidth"),
    );
    await execute(
      `document.querySelector('button[aria-label="Buka navigasi"]').click()`,
    );
    await until(`document.querySelector('[role=dialog] aside')!==null`);
    await execute(
      `Array.from(document.querySelectorAll('[role=dialog] aside button')).find(item=>item.textContent.trim()==='Formulir').click()`,
    );
    await closeDialog();
    await until(
      `document.querySelector('.workspace-topbar h1')?.textContent.includes('Formulir')`,
    );
    await execute(`window.navigate('/dashboard/citation')`);
    await until(`document.body.textContent.includes('Research methods')`);
    await screenshot("workspace-references");
    await setValue("[data-tour=reference-search]", "no match");
    await execute(`document.querySelector(".workspace-search button").click()`);
    await until(`document.activeElement.matches('[data-tour=reference-search]') && !document.activeElement.value`);
    await shortcut();
    await until(`document.activeElement.matches('${quickInput}')`);
    await screenshot("workspace-quick-narrow");
    assert.ok(await execute(`document.querySelector(".workspace-quick").scrollWidth<=document.querySelector(".workspace-quick").clientWidth`));
    await press("Escape");
    await closeDialog();
    await execute(`window.navigate('/dashboard/projects/cloud')`);
    await until(`document.body.textContent.includes('Dokumenmu, kapan saja')`);
    await execute(`window.navigate('/dashboard')`);
    await until(`document.querySelectorAll('[data-document-id]').length===5`);

    win.setSize(1360, 940);
    await execute(
      `window.installation.firstInstalled=true;window.installation.seenGuides={};window.mountWorkspace()`,
    );
    await until(`document.querySelector('[data-guide-announcement]')`);
    assert.equal(
      await execute(
        `document.querySelectorAll('[data-guide-announcement] [data-guide-id]').length`,
      ),
      4,
    );
    assert.equal(
      await execute(`!!document.querySelector('[data-tour-panel]')`),
      false,
    );
    await assertGuideVisuals(execute, true);
    await screenshot("workspace-welcome-summary");
    await execute(`window.changeTheme('dark')`);
    await assertGuideVisuals(execute, true);
    await screenshot("workspace-welcome-summary-dark");
    await execute(`window.changeTheme('light')`);
    await clickText("Lanjut tur");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=documents]') && document.querySelector('[data-tour-highlight]')`,
    );
    assert.equal(
      await execute(
        `document.querySelector('[data-tour-panel]').getAttribute('aria-modal')`,
      ),
      "false",
    );
    assert.deepEqual(
      await execute(
        `Array.from(document.querySelector('[data-tour-panel] select').options).map(item=>item.textContent.trim())`,
      ),
      [
        "Membuat dan membuka dokumen",
        "Mencari dan memilih dokumen",
        "Mengelola referensi",
        "Detail dan ekspor dokumen",
      ],
    );
    await assertGuideVisuals(execute);
    await screenshot("workspace-welcome-guide");
    await execute(`window.changeTheme('dark')`);
    await assertGuideVisuals(execute);
    await screenshot("workspace-welcome-guide-dark");
    await execute(`window.changeTheme('light')`);
    for (const step of ["document-import", "document-open", "organize"])
      await advanceGuide(step);
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=organize]') && document.querySelector('[data-tour-highlight]')`,
    );
    await clickText("Fokus ke kontrol");
    assert.equal(await execute("document.activeElement.type"), "search");
    await setValue("input[type=search]", "Judul baru");
    await until(`document.querySelectorAll('[data-document-id]').length===1`);
    await execute(
      `document.querySelector('[data-tour=document-sort]').focus()`,
    );
    win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Tab" });
    win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Tab" });
    assert.ok(
      await execute(
        `!!document.activeElement.closest('[data-tour-panel],[data-tour="document-filters"]')`,
      ),
    );
    for (const step of [
      "document-category",
      "document-sort",
      "document-select",
      "references",
    ])
      await advanceGuide(step);
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=references]') && document.querySelector('[data-tour="reference-add"]')`,
    );
    await screenshot("workspace-guide-references");
    await execute(
      `document.querySelector('[data-tour="reference-add"]').click()`,
    );
    await until(
      `document.querySelector('[role=dialog]:not([data-tour-panel]):not([data-state=closed])') && getComputedStyle(document.querySelector('[data-tour-overlay]')).visibility==='hidden'`,
    );
    await clickText("Batal");
    await until(
      `!document.querySelector('[role=dialog]:not([data-tour-panel]):not([data-state=closed])') && getComputedStyle(document.querySelector('[data-tour-overlay]')).visibility==='visible'`,
    );
    for (const step of [
      "reference-zotero",
      "reference-search",
      "reference-library",
      "exports",
    ])
      await advanceGuide(step);
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=exports]') && document.querySelector('[data-tour="document-actions"]')`,
    );
    await menu("doc7");
    await until(
      `getComputedStyle(document.querySelector('[data-tour-overlay]')).visibility==='hidden'`,
    );
    await execute(
      `document.querySelector('[role=menu]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))`,
    );
    await until(
      `!document.querySelector('[role=menu][data-state=open]') && getComputedStyle(document.querySelector('[data-tour-overlay]')).visibility==='visible'`,
    );
    await screenshot("workspace-guide-exports");
    await advanceGuide("export-many");
    await advanceGuide("export-location");
    await clickText("Selesai");
    await closeDialog();
    assert.deepEqual(
      await execute("window.installation.seenGuides"),
      await execute("window.workspaceSeen"),
    );
    await remountWorkspace();
    assert.equal(
      await execute(`!!document.querySelector('[role=dialog]')`),
      false,
    );

    await execute(`document.querySelector('.workspace-toolbar a[aria-label="Pengaturan"]').click()`);
    await until(
      `document.querySelector('#settings-categories a') && document.querySelector('#settings-about [data-license-open]')`,
    );
    assert.ok(
      await execute(`document.body.textContent.includes('Jepi Okta Mipa')`),
    );
    await execute(`document.querySelector('[data-license-open]').click()`);
    await until(
      `document.querySelector('[data-license-dialog] [data-license-text]')`,
    );
    assert.ok(
      await execute(
        `document.querySelector('[data-license-text]').textContent.includes('Copyright (C) 2026 Jepi Okta Mipa and contributors.')`,
      ),
    );
    assert.ok(
      await execute(
        `document.querySelector('[data-license-text]').textContent.includes('GNU GENERAL PUBLIC LICENSE') && document.querySelector('[data-license-text]').textContent.includes('WITHOUT ANY WARRANTY')`,
      ),
    );
    await execute(
      `document.querySelector('[data-license-text]').scrollTop=document.querySelector('[data-license-text]').scrollHeight`,
    );
    assert.ok(
      await execute(
        `document.querySelector('[data-license-text]').scrollTop>0`,
      ),
      "the complete offline license must scroll within its dialog",
    );
    assert.ok(
      await execute(
        `(()=>{const rect=document.querySelector('[data-license-dialog]').getBoundingClientRect();return rect.top>=0 && rect.bottom<=innerHeight})()`,
      ),
    );
    await execute(`window.changeLanguage('en')`);
    await until(
      `document.querySelector('[data-license-dialog]').textContent.includes('Software license')`,
    );
    await execute(`document.querySelector('[data-license-source]').click()`);
    assert.deepEqual(await execute(`window.licenseSources`), [
      "https://github.com/jefyokta/hightex-desktop",
    ]);
    await execute(`window.changeLanguage('id')`);
    await until(
      `document.querySelector('[data-license-dialog]').textContent.includes('Lisensi perangkat lunak')`,
    );
    await screenshot("desktop-license-offline");
    await execute(
      `Array.from(document.querySelectorAll('[data-license-dialog] button')).find(button=>button.textContent.trim()==='Tutup').click()`,
    );
    await until(`!document.querySelector('[data-license-dialog]')`);
    assert.equal(await execute("window.categoryUpdates"), 0);
    await execute(`document.querySelector('#settings-categories a').click()`);
    await until(`document.querySelector('.workspace-topbar [data-tour=category-check]')`);
    await execute("window.categoryUpdateFails=true");
    await clickText("Periksa pembaruan");
    await until(
      `document.querySelector('[data-category-page] [role=alert]')`,
    );
    assert.equal(await execute("window.categoryUpdates"), 1);
    await execute("window.categoryUpdateFails=false");
    await clickText("Periksa pembaruan");
    await until(
      `document.querySelector('[data-category-page] [role=status]')`,
    );
    assert.equal(await execute("window.categoryUpdates"), 2);
    await execute(`window.navigate('/dashboard')`);
    await until(`document.querySelector('[data-document-id]')`);

    // Manual replay selects features by stable ID and never marks unopened ones seen.
    await execute(
      `delete window.installation.seenGuides.references;delete window.installation.seenGuides['document-exports']`,
    );
    await clickText("Panduan penggunaan");
    await until(`document.querySelector('[data-guide-announcement] select')`);
    await setValue("[data-guide-announcement] select", "references");
    await execute(`window.changeLanguage('en')`);
    await until(
      `document.querySelector('[data-guide-announcement]')?.textContent.includes('Feature guides')`,
    );
    await clickText("Start guide");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=references]') && document.querySelector('[data-tour-highlight]')`,
    );
    for (const step of [
      "reference-zotero",
      "reference-search",
      "reference-library",
    ])
      await advanceGuide(step, "Next");
    await clickText("Done");
    await closeDialog();
    assert.equal(await execute("window.installation.seenGuides.references"), 2);
    assert.equal(
      await execute(
        `window.installation.seenGuides['document-exports']===undefined`,
      ),
      true,
    );
    await execute(
      `window.changeLanguage('id');window.installation.firstInstalled=false;window.mountWorkspace()`,
    );
    await until(`document.querySelector('[data-guide-announcement]')`);
    assert.deepEqual(
      await execute(
        `Array.from(document.querySelectorAll('[data-guide-id]')).map(item=>item.dataset.guideId)`,
      ),
      ["document-exports"],
    );
    await clickText("Lewati panduan");
    await closeDialog();
    await execute(
      `window.installation.currentVersion='1.2.1';window.mountWorkspace()`,
    );
    await until(`document.querySelectorAll('[data-document-id]').length===5`);
    await execute(
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
    );
    assert.equal(
      await execute(`!!document.querySelector('[role=dialog]')`),
      false,
    );

    // A release summary appears before the tour; skipping marks all new features.
    await execute(
      `window.addRelease();window.installation.currentVersion='1.3.0';window.mountWorkspace()`,
    );
    await until(
      `document.querySelector('[data-guide-announcement]')?.textContent.includes('Yang baru di HighTex')`,
    );
    assert.deepEqual(
      await execute(
        `Array.from(document.querySelectorAll('[data-guide-id]')).map(item=>item.dataset.guideId)`,
      ),
      ["fixture-1-3-0", "fixture-second"],
    );
    assert.equal(
      await execute(`!!document.querySelector('[data-tour-panel]')`),
      false,
    );
    await screenshot("workspace-update-summary");
    await clickText("Lewati panduan");
    await closeDialog();
    assert.equal(
      await execute(`window.installation.seenGuides['fixture-1-3-0']`),
      1,
    );
    assert.equal(
      await execute(`window.installation.seenGuides['fixture-second']`),
      1,
    );
    await remountWorkspace();
    assert.equal(
      await execute(`!!document.querySelector('[role=dialog]')`),
      false,
    );
    await clickText("Panduan penggunaan");
    await until(
      `document.querySelector('[data-guide-announcement] select')?.options.length===6`,
    );
    assert.deepEqual(
      await execute(
        `Array.from(document.querySelector('[data-guide-announcement] select').options).slice(0,2).map(item=>item.textContent.trim())`,
      ),
      ["Memformat tulisan", "Panel sitasi dan dokumen"],
    );
    await setValue("[data-guide-announcement] select", "references");
    await clickText("Mulai panduan");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=references]') && document.querySelector('[data-tour-highlight]')`,
    );
    await setValue("[data-tour-panel] select", "fixture-1-3-0");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=documents]') && document.querySelector('[data-tour="document-create"]')`,
    );
    win.setSize(540, 900);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.ok(
      await execute(
        `(()=>{const box=document.querySelector('[data-tour-panel]').getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight})()`,
      ),
    );
    await screenshot("workspace-guide-mobile");
    await clickText("Berikutnya");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=exports]') && document.querySelector('[data-tour-highlight]')`,
    );
    assert.equal(
      await execute(`document.querySelector('[data-tour-panel] select').value`),
      "fixture-1-3-0",
    );
    await clickText("Selesai");
    await closeDialog();

    // Do not interrupt an existing dialog or lose the automatic announcement.
    await execute(
      `delete window.installation.seenGuides.references;const blocker=document.createElement('div');blocker.id='fixture-blocker';blocker.setAttribute('role','dialog');document.body.append(blocker);window.mountWorkspace()`,
    );
    await until(`document.querySelectorAll('[data-document-id]').length===5`);
    assert.equal(
      await execute(`!!document.querySelector('[data-guide-announcement]')`),
      false,
    );
    await execute(`document.querySelector('#fixture-blocker').remove()`);
    await until(`document.querySelector('[data-guide-announcement]')`);
    await clickText("Lewati panduan");
    await closeDialog();
    // Real 1.3.0 release: fallback controls, live targets, localization and no automatic edits.
    win.setSize(1360, 940);
    const profileBefore = await execute(
      "window.db.documents.toArray().then(docs=>JSON.stringify(docs))",
    );
    await execute(
      `window.restoreRelease130();window.installation.currentVersion='1.3.0';window.mountWorkspace()`,
    );
    await until(`document.querySelector('[data-guide-announcement]')`);
    assert.deepEqual(
      await execute(
        `Array.from(document.querySelectorAll('[data-guide-id]')).map(item=>item.dataset.guideId)`,
      ),
      ["form-generation", "lecturer-directory"],
    );
    await clickText("Lanjut tur");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=forms-stage]')?.textContent.includes('B0/B1') && document.querySelector('[data-tour=forms-stage]')`,
    );
    await screenshot("release130-forms-stage");
    await advanceGuide("forms-data");
    await advanceGuide("forms-document");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=forms-document]') && document.querySelector('#forms-document') && document.querySelector('[data-tour-highlight]')`,
    );
    await until(`document.querySelector('[data-tour-next]')?.textContent.trim()==='Lewati langkah'`);
    await execute(`document.querySelector('[data-tour-next]').focus()`);
    for (const [keyCode, step] of [["Right", "forms-selection"], ["Left", "forms-document"]]) {
      win.webContents.sendInputEvent({ type: "keyDown", keyCode });
      win.webContents.sendInputEvent({ type: "keyUp", keyCode });
      await until(`document.querySelector('[data-tour-panel]').dataset.tourStep==='${step}'`);
    }
    // The tour waits for the user's selection; it never chooses a document on their behalf.
    assert.equal(
      await execute(`document.querySelector('#forms-document').value`),
      "",
    );
    await chooseFilter("#forms-document", "Judul baru tersimpan");
    await until(
      `document.querySelector('[data-tour="forms-workspace"]') && document.querySelector('[data-tour-next]')?.textContent.trim()==='Berikutnya' `,
    );
    for (const step of [
      "forms-selection",
      "forms-preview",
      "forms-export",
    ]) {
      await clickText("Berikutnya");
      await until(
        `document.querySelector('[data-tour-panel][data-tour-step=${step}]') && document.querySelector('[data-tour-highlight]')`,
      );
    }
    assert.equal(
      await execute(
        `document.querySelector('[data-tour="forms-export"]').disabled`,
      ),
      false,
    );
    await screenshot("release130-forms-export");
    await clickText("Berikutnya");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=profile-identity]') && document.querySelector('[data-tour="default-profile-identity"]') && document.querySelector('[data-tour-highlight]')`,
    );
    await clickText("Berikutnya");
    await until(
      `document.querySelector('[data-tour-panel][data-tour-step=profile-advisors]') && document.querySelector('[data-tour-highlight]')`,
    );
    await execute(`window.changeLanguage('en')`);
    await until(
      `document.querySelector('[data-tour-panel]')?.textContent.includes('Choose advisors from the directory')`,
    );
    await screenshot("release130-lecturers-en");
    await execute(`window.changeLanguage('id')`);
    for (const step of [
      "lecturer-manage",
      "profile-committee",
      "default-profile-save",
    ]) {
      await clickText("Berikutnya");
      await until(
        `document.querySelector('[data-tour-panel][data-tour-step=${step}]') && document.querySelector('[data-tour-highlight]')`,
      );
    }
    await clickText("Selesai");
    await until(
      `!document.querySelector('[data-tour-panel]') && document.querySelector('[data-document-id]')`,
    );
    assert.equal(await execute("window.profileSaves"), 0);
    assert.equal(await execute("window.formExports"), 0);
    assert.equal(
      await execute(
        "window.db.documents.toArray().then(docs=>JSON.stringify(docs))",
      ),
      profileBefore,
    );
    assert.equal(
      await execute(`window.installation.seenGuides['form-generation']`),
      2,
    );
    assert.equal(
      await execute(`window.installation.seenGuides['lecturer-directory']`),
      4,
    );
    // No-document fallback remains usable on a narrow window.
    await execute(`window.db.documents.clear()`);
    await until(`!document.querySelector('#workspace-rail section button[title]')`);
    await clickText("Panduan penggunaan");
    await until(`document.querySelector('[data-guide-announcement] select')`);
    await setValue("[data-guide-announcement] select", "form-generation");
    await clickText("Mulai panduan");
    await until(`document.querySelector('[data-tour-panel][data-tour-step=forms-stage]')`);
    await advanceGuide("forms-data");
    await advanceGuide("forms-document");
    await until(
      `document.querySelector('[data-tour="forms-empty"]') && document.querySelector('[data-tour-panel]')?.textContent.includes('Belum ada dokumen')`,
    );
    win.setSize(540, 900);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.ok(
      await execute(
        `(()=>{const r=document.querySelector('[data-tour-panel]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()`,
      ),
    );
    assert.equal(
      await execute(
        `document.querySelector('[data-tour-next]:enabled')?.textContent.trim()==='Lewati langkah'`,
      ),
      true,
    );
    await screenshot("release130-forms-empty-mobile");
    await execute(
      `document.querySelector('[data-tour-panel] button[aria-label="Lewati panduan"]').click()`,
    );
    await until(`!document.querySelector('[data-tour-panel]')`);
    win.setSize(1360, 940);
    for (const feature of ["document-filters", "document-exports"]) {
      await clickText("Panduan penggunaan");
      await until(`document.querySelector('[data-guide-announcement] select')`);
      await setValue("[data-guide-announcement] select", feature);
      await clickText("Mulai panduan");
      await until(
        `document.querySelector('[data-tour-panel]') && document.querySelector('[data-tour="document-empty"]') && document.querySelector('[data-tour-highlight]')`,
      );
      assert.equal(
        await execute(
          `document.querySelector('[data-tour-next]:enabled')?.textContent.trim()==='Lewati langkah'`,
        ),
        true,
      );
      await execute(
        `document.querySelector('[data-tour-panel] button[aria-label="Lewati panduan"]').click()`,
      );
      await until(`!document.querySelector('[data-tour-panel]')`);
    }
    assert.equal(
      await execute("window.categoryUpdates"),
      2,
      "guides do not refresh categories automatically",
    );
    console.log(
      "PASS: 14 baseline workspace steps, document-dependent empty-state gates, category refresh on explicit click, offline failure and successful retry.",
    );
    console.log(
      "PASS: real 1.3.0 forms and lecturer tours, fallback before document selection, live targets, local default save guidance, English/Indonesian, route restoration, empty mobile state and no automatic profile/document writes or exports.",
    );
    console.log(
      "PASS: automatic feature summaries, skip-all-seen, ID-based feature selection, visited-only manual replay, localized steps, current-release-first, deferred announcements, no repeat on ordinary updates, italic Indonesian titles/keywords, neutral workspace surfaces.",
    );
    console.log(
      "PASS: dashboard search/filter/sort, recent order, open/create, draft cancellation, failed save retry, current profile preservation, export routing, scoped bulk selection/deletion/cancellation, live language, dark theme, responsive drawer and secondary pages.",
    );
    console.log(
      "PASS: theme-matched tour and announcement, temporary dimmed backdrop, readable primary actions and preserved spotlight interactions.",
    );
    console.log(
      "PASS: offline GPL license, creator/copyright notice, bounded license scrolling, live English/Indonesian labels and source-code link.",
    );
    console.log("Screenshots: " + profile);
  })
  .catch(async (error) => {
    console.error(error);
    if (win)
      console.error(
        await execute("document.body.innerText.slice(-4000)").catch(() => ""),
      );
    process.exitCode = 1;
  })
  .finally(async () => {
    win?.destroy();
    await vite?.close();
    await new Promise((resolve) =>
      server ? server.close(resolve) : resolve(),
    );
    app.exit(process.exitCode ?? 0);
  });
