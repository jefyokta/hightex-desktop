// Isolated renderer fixture: synthetic references, no user database or external navigation.
const { app, BrowserWindow } = require("electron");
const { createServer } = require("node:http");
const { mkdtempSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const artifacts = mkdtempSync(
  path.join(os.tmpdir(), "hightex-reference-viewer-"),
);
app.setPath("userData", artifacts);
app.disableHardwareAcceleration();
let vite, server, win;
const deadline = setTimeout(() => {
  console.error("Reference viewer fixture deadline");
  app.exit(1);
}, 60000);
deadline.unref();
const html = `<!doctype html><html><body style="padding:32px"><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {CiteUtils} from 'bibtex.js';
import {CitationList} from '/src/components/citation/citation-list.tsx';
import {EditorCitationList} from '/src/components/citation/editor-citation-list.tsx';
import {ConfigContextProvider} from '/src/context/config-context.tsx';
import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
import {useReferenceCatalog} from '/src/hooks/use-reference-catalog.ts';
import {Toaster} from 'sonner';
import {plugins} from '/src/utils/citation-engine.ts';import locale from '/src/assets/locales-id-ID.xml?raw';
import '/src/App.css';
plugins.config.get('@csl').locales.add('id-ID',locale);
let config={language:'id',theme:'light'};let configListener;
window.config={get:()=>config,ready:async()=>config,onChange:fn=>{configListener=fn;return()=>{}}};
window.language=language=>{config={...config,language};configListener(config)};
window.opened=[];window.deleted=[];window.copied=[];
window.file={openExternal:async url=>{if(window.failOpen)throw Error('Fixture open failure');window.opened.push(url)}};
Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{if(window.failCopy)throw Error('Fixture copy failure');window.copied.push(text)}}});
const full=new CiteUtils({id:'full',type:'article-journal',title:'Designing better research: a connected reference library',
author:[{given:'Jane',family:'Doe'},{literal:'Research Systems Group'}],issued:{'date-parts':[[2026]]},
'container-title':'Journal of Research & Design',publisher:'Academic Press',volume:'12',issue:'3',page:'10–24',
DOI:'http://dx.doi.org/10.1234/research.2026',URL:'https://publisher.example/research',abstract:'A reference library connects research to its original sources. This study explores accessible information design and reliable scholarly workflows.'}).setId('stored-key');
const sparse=new CiteUtils({id:'sparse',type:'book',title:'A reference without online sources',editor:[{literal:'Editorial Board'}],issued:{'date-parts':[[2025]]}}).setId('sparse');
const invalid=new CiteUtils({id:'invalid',type:'book',title:'Reference with an unsupported source',author:[{literal:'Writer'}],issued:{'date-parts':[[2024]]},URL:'http://publisher.example/legacy',DOI:'not-a-doi'}).setId('invalid');
const usage={status:'ready',byKey:new Map([['stored-key',[{chapterId:'chapter-1',chapterTitle:'Introduction',path:[0],excerpt:'A cited reference.'}]]])};
const root=createRoot(document.getElementById('root'));
window.show=kind=>root.render(React.createElement(ConfigContextProvider,null,
React.createElement(React.Fragment,null,kind==='editor'?React.createElement(EditorCitationList,{citations:[full]}):React.createElement(CitationList,{cites:[full,sparse,invalid],usage,onDelete:id=>deleted.push(id)}),React.createElement(Toaster))));
window.show('library');
window.setupEdit=async()=>{
 const db=window.db=HighTexDB.getInstance();await db.open();
 await db.cite.put({key:'stored-key',documentId:'owner',bib:'@article{original,title={Designing better research},author={Doe, Jane and {Research Group}},year={2026},journal={Research Journal},doi={10.1234/original},abstract={Keep this abstract},customfield={Keep this field}}'});
 window.savedCount=0;
 function LiveLibrary({kind}){
  const {repository,citations}=useReferenceCatalog();
  const save=async(citation,values)=>{
   if(window.suspendSave)await new Promise(resolve=>window.finishSave=resolve);
   if(window.failSave)throw Error('Fixture write failure');
   await repository.updateDetails(citation,values);window.savedCount++;
  };
  return kind==='editor'?React.createElement(EditorCitationList,{citations,onSave:save}):React.createElement(CitationList,{cites:citations,usage,onSave:kind==='snapshot'?undefined:save,onDelete:id=>deleted.push(id)});
 }
 window.showEdit=kind=>root.render(React.createElement(ConfigContextProvider,null,React.createElement(LiveLibrary,{kind}),React.createElement(Toaster)));
 window.showEdit('library');
};
</script></body></html>`;
const execute = (code) =>
  win.webContents.executeJavaScript(
    `(async()=>await eval(${JSON.stringify(code)}))()`,
    true,
  );
async function until(code) {
  const end = Date.now() + 10000;
  while (!(await execute(`Boolean(${code})`))) {
    if (Date.now() > end) throw Error(`Timed out: ${code}`);
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
}
const click = (selector) =>
  execute(`document.querySelector(${JSON.stringify(selector)}).click()`);
const open = (key) =>
  click(`[data-citation-key="${key}"] [data-slot="dialog-trigger"]`);
const close = async () => {
  await click('[data-reference-viewer] [data-slot="dialog-close"]');
  await until('!document.querySelector("[data-reference-viewer]")');
};
async function screenshot(name) {
  await execute(
    "Promise.all(document.getAnimations().map(animation=>animation.finished.catch(()=>{}))).then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))",
  );
  writeFileSync(
    path.join(artifacts, name),
    (await win.webContents.capturePage()).toPNG(),
  );
}
app
  .whenReady()
  .then(async () => {
    const project = path.resolve(__dirname, "../..");
    const { createServer: createVite } = await import("vite");
    vite = await createVite({
      configFile: false,
      root: project,
      cacheDir: path.join(artifacts, "vite"),
      plugins: [
        (await import("@vitejs/plugin-react")).default(),
        (await import("@tailwindcss/vite")).default(),
      ],
      resolve: { alias: { "@": path.join(project, "src") } },
      server: { middlewareMode: true, hmr: false },
      logLevel: "error",
    });
    server = createServer(async (request, response) => {
      if (request.url === "/") {
        response.setHeader("content-type", "text/html");
        response.end(await vite.transformIndexHtml("/", html));
      } else
        vite.middlewares(request, response, () => {
          response.writeHead(404);
          response.end();
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    win = new BrowserWindow({
      show: false,
      width: 1120,
      height: 900,
      webPreferences: { contextIsolation: true, backgroundThrottling: false },
    });
    const errors = [];
    win.webContents.on("console-message", (event) => {
      if (event.level === "error") errors.push(event.message);
    });
    await win.loadURL(`http://127.0.0.1:${server.address().port}/`);
    if (process.env.HIGHTEX_REFERENCE_EDIT) {
      await until("window.setupEdit");
      await execute("setupEdit()");
      await require("./reference-edit.cjs").run({
        execute,
        until,
        click,
        open,
        close,
        screenshot,
        win,
        errors,
        artifacts,
      });
      return;
    }
    await until('document.querySelector("[data-citation-key=stored-key]")');
    assert.equal(
      await execute('document.querySelectorAll("[data-citation-usage=\\"1\\"] [data-slot=badge]").length'),
      1,
    );
    assert.equal(
      await execute('document.querySelectorAll("[data-citation-usage=\\"0\\"][data-slot=badge]").length'),
      2,
    );
    await execute(
      '(()=>{const row=document.querySelector("[data-citation-key=stored-key] .library-entry");const bounds=row.getBoundingClientRect();document.elementFromPoint(bounds.left+2,bounds.top+2).click()})()',
    );
    await until('document.querySelector("[data-reference-viewer]")');
    await close();
    await click(
      '[data-citation-key="stored-key"] .library-actions button:first-child',
    );
    await until("copied.length===1");
    assert.equal(
      await execute('!!document.querySelector("[data-reference-viewer]")'),
      false,
    );
    await execute("window.copied=[]");
    await screenshot("library.png");
    await open("stored-key");
    await until('document.querySelector("[data-reference-viewer]")');
    const content = await execute(
      'document.querySelector("[data-reference-viewer]").textContent',
    );
    for (const text of [
      "Detail referensi",
      "Jane Doe",
      "Research Systems Group",
      "Journal of Research & Design",
      "stored-key",
      "10.1234/research.2026",
    ])
      assert(
        content.toLowerCase().includes(text.toLowerCase()),
        `${text}: ${content}`,
      );
    assert(!content.includes("A reference library connects research"));
    await screenshot("details-light.png");
    await click(
      '[data-reference-viewer] a[href="https://doi.org/10.1234/research.2026"]',
    );
    await click(
      '[data-reference-viewer] a[href="https://publisher.example/research"]',
    );
    assert.deepEqual(await execute("opened"), [
      "https://doi.org/10.1234/research.2026",
      "https://publisher.example/research",
    ]);
    await click(
      '[data-reference-viewer] [data-state="active"][role="tabpanel"] button',
    );
    await until("copied.length===1");
    assert((await execute("copied[0]")).includes("Doe"));
    await execute(
      'document.querySelector(\'[data-reference-viewer] [role="tab"][data-state="inactive"]\').dispatchEvent(new MouseEvent("mousedown",{bubbles:true,button:0}))',
    );
    await until(
      'document.querySelector(\'[data-reference-viewer] [role="tab"][data-state="active"]\').textContent==="BibTeX"',
    );
    await click(
      '[data-reference-viewer] [data-state="active"][role="tabpanel"] button',
    );
    await until("copied.length===2");
    assert((await execute("copied[1]")).startsWith("@article{stored-key,"));
    await execute("window.failCopy=true");
    await click(
      '[data-reference-viewer] [data-state="active"][role="tabpanel"] button',
    );
    await until(
      'document.querySelector("[data-sonner-toast][data-type=error]")',
    );
    await execute("window.failOpen=true");
    await click("[data-reference-viewer] a");
    await until(
      'document.body.innerText.includes("Sumber belum berhasil dibuka")',
    );
    await execute(
      "document.documentElement.classList.add('dark');language('en')",
    );
    await until(
      'document.querySelector("[data-reference-viewer]").textContent.includes("Reference details")',
    );
    await screenshot("details-dark.png");
    win.setSize(420, 740);
    await until("innerWidth===420");
    await execute(
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
    );
    await screenshot("details-narrow.png");
    const bounds = await execute(
      '(()=>{const el=document.querySelector("[data-reference-viewer]");const s=getComputedStyle(el);return {rect:el.getBoundingClientRect().toJSON(),width:innerWidth,height:innerHeight,scroll:el.scrollWidth,client:el.clientWidth,css:{maxHeight:s.maxHeight,height:s.height,transform:s.transform,color:s.color,classes:el.className}}})()',
    );
    assert(
      bounds.rect.left >= 0 &&
        bounds.rect.right <= bounds.width &&
        bounds.rect.top >= 0 &&
        bounds.rect.bottom <= bounds.height &&
        bounds.scroll <= bounds.client + 1,
      JSON.stringify({ bounds, artifacts }),
    );
    await close();
    await open("sparse");
    await until('document.querySelector("[data-reference-viewer]")');
    assert(
      await execute(
        'document.querySelector("[data-reference-viewer]").innerText.includes("does not include a DOI")',
      ),
    );
    assert.equal(
      await execute(
        'document.querySelectorAll("[data-reference-viewer] a").length',
      ),
      0,
    );
    await close();
    await open("invalid");
    await until('document.querySelector("[data-reference-viewer]")');
    assert.equal(
      await execute(
        'document.querySelectorAll("[data-reference-viewer] a").length',
      ),
      0,
    );
    assert(
      await execute(
        'document.querySelector("[data-reference-viewer]").innerText.includes("http://publisher.example/legacy")',
      ),
    );
    await close();
    await execute("show('editor')");
    await until(
      'document.querySelector("[data-citation-key=stored-key] [data-slot=dialog-trigger]")',
    );
    await open("stored-key");
    await until('document.querySelector("[data-reference-viewer]")');
    assert.equal(await execute("deleted.length"), 0);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        result: "PASS",
        scope:
          "library/editor viewer, metadata, APA/BibTeX copy, source IPC, failure feedback, sparse/unsupported sources, language switch, dark/narrow layouts",
        artifacts,
      }),
    );
  })
  .then(async () => {
    clearTimeout(deadline);
    win?.destroy();
    server?.close();
    await vite?.close();
    app.exit(0);
  })
  .catch(async (error) => {
    console.error(error);
    clearTimeout(deadline);
    win?.destroy();
    server?.close();
    await vite?.close();
    app.exit(1);
  });
