// Opt-in, isolated Electron profile; no backend or real application data.
// node_modules/.bin/electron tests/integration/preview-equivalence.cjs
const { app, BrowserWindow } = require("electron");
const { createServer } = require("node:http");
const {
  mkdtempSync,
  writeFileSync,
} = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { zipSync, strToU8 } = require("fflate");
const profilePath = mkdtempSync(
  path.join(os.tmpdir(), "hightex-preview-check-"),
);
app.setPath("userData", profilePath);
app.commandLine.appendSwitch("disable-gpu");
let devServer;
const parent = `<!doctype html><html><body style="margin:0;background:white"><script>
window.categories=[];window.config={get:()=>({language:'en'}),ready:async()=>{},onChange:()=>()=>{}};
window.academicLoads=0;window.cloudLocked=false;window.cloudOffline=false;
window.cloudSession={sessionId:'preview-session',accountId:'12',serverUrl:'http://demo/api/'};
window.hightex={categories:async()=>window.categories,cloud:{
 context:async()=>window.cloudSession,
 binding:async()=>window.cloudLocked?{serverDocumentId:'server-doc'}:null,
 academic:{locked:async()=>window.cloudLocked,load:async()=>{
  window.academicLoads++;if(window.cloudOffline)throw Error('Offline');
  return structuredClone(window.cloudAcademic);
 }}
}};
window.profile={get(){throw Error('Actor profile accessed')},picture(){throw Error('Actor picture accessed')}};
window.done=false;window.error=null;window.current=null;window.printErrors=[];
window.ipcRenderer={send:(channel,payload)=>{if(String(channel).startsWith('page:error:'))window.printErrors.push(payload)},on:()=>()=>{},off:()=>{},invoke:async()=>undefined};
window.capture = async payload => {
 const frame = document.createElement("iframe");
 frame.style="position:fixed;left:-4000px;width:1280px;height:2000px";
 const loaded = new Promise(resolve => frame.onload = resolve);
 frame.src="/_capture";
 document.body.append(frame);
 try {
  await loaded;
  return structuredClone(await frame.contentWindow.capture(payload));
 } finally { frame.remove(); }
};
window.hightex.submission={
 preview:async(key,input)=>window.capture(input),
 releasePreview:async()=>{}
};
window.addEventListener('message',event=>{
 const frame=document.querySelector('iframe');if(event.source!==frame?.contentWindow)return;
 if(event.data?.type==='snapshot:preview:ready'&&window.current)frame.contentWindow.postMessage({...window.current,type:'snapshot:preview:init',request:event.data.request},location.origin);
 if(event.data?.type==='snapshot:preview:error')window.error=event.data.diagnostic||'preview_failed';
 if(['page:rendered','snapshot:preview:rendered'].includes(event.data?.type))window.done=true;
});
window.openFrame=async(url,payload)=>{
 document.querySelector('iframe')?.remove();window.done=false;window.error=null;window.current=payload ? await window.capture({...payload,documentId:"same-local-id"}) : null;
 const frame=document.createElement('iframe');frame.style='border:0;width:2750px;height:2250px;display:block;transform:scale(.4);transform-origin:top left';
 frame.onload=()=>{const win=frame.contentWindow;win.hightex=window.hightex;win.config=window.config;win.document.body.classList.add('preview');};
 frame.src=url;document.body.append(frame);
};
</script></body></html>`;
const viewerPage = parent.replace(
  "</body>",
  `<div id="viewer"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {SubmissionSnapshotViewer} from '/src/components/submission/snapshot-viewer.tsx';
import {readSnapshot} from '/src/review/snapshot-reader.ts';
import '/src/App.css';
const root=createRoot(document.getElementById('viewer'));
window.mountViewer=async bytes=>{
 const snapshot=await readSnapshot(new Uint8Array(bytes),{kind:'local',filename:'demo.hightex'});
 root.render(React.createElement(React.StrictMode,null,React.createElement(SubmissionSnapshotViewer,{snapshot,onBack(){}})));
};
</script></body>`,
);
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://local").pathname;
  if (pathname === "/_preview-check") {
    response.setHeader("Content-Type", "text/html");
    response.end(await devServer.transformIndexHtml(pathname, parent));
    return;
  }
  if (pathname === "/_viewer-check") {
    response.setHeader("Content-Type", "text/html");
    response.end(await devServer.transformIndexHtml(pathname, viewerPage));
    return;
  }
  if (pathname === "/_capture") {
    response.setHeader("Content-Type", "text/html");
    response.end(await devServer.transformIndexHtml(pathname, `<!doctype html><body>
      <script type="module">
        import "/src/App.tsx";
        import { SubmissionRender } from "/src/review/submission-render.ts";
        import { captureDocumentPDF } from "/src/document-export/capture.ts";
        window.capture = async raw => {
          const input = structuredClone(raw);
          const signal = new AbortController().signal;
          if (!input.draft) return SubmissionRender.capture(input, signal);
          window.profile = { get: () => input.draft.profile, picture: () => input.picture };
          return {snapshot: await captureDocumentPDF(input.documentId, signal)};
        };
      </script></body>`));
    return;
  }
  if (pathname.startsWith("/submission/print/") || pathname.startsWith("/document/")) {
    response.setHeader("Content-Type", "text/html");
    response.end(await devServer.transformIndexHtml(pathname,
      `<!doctype html><script>window.__errors=[];
        addEventListener("error",event=>__errors.push(String(event.error?.stack||event.message)));
        addEventListener("unhandledrejection",event=>__errors.push(String(event.reason?.stack||event.reason)));
      </script><div id="root"></div><script type="module" src="/src/main.tsx"></script>`));
    return;
  }
  devServer.middlewares(request, response);
});
const js = (value) => JSON.stringify(value);
let win;
const execute = (code) => win.webContents.executeJavaScript(code);
const waitForRender = async () => {
  const started = Date.now();
  while (Date.now() - started < 45000) {
    const state = await execute("({done:window.done,error:window.error,printErrors:window.printErrors})");
    if (state.printErrors?.length)
      throw Error("Print error: " + JSON.stringify(state.printErrors));
    if (state.error) throw Error(`Preview error: ${state.error}`);
    if (state.done) {
      await execute(
        "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
      );
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error("Preview render timed out: " + JSON.stringify(await execute(
    `(()=>{const frame=document.querySelector("iframe");const doc=frame?.contentDocument;
      return {src:frame?.src,pages:doc?.querySelectorAll(".pagedjs_page").length,
        root:doc?.querySelector("#root")?.innerHTML?.length,
        errors:frame?.contentWindow?.__errors,
        text:doc?.body?.innerText?.slice(0,300),error:window.error,current:Boolean(window.current)}})()`,
  )));
};
const legacyMetrics = () =>
  execute(
    `(()=>{const doc=document.querySelector('iframe').contentDocument;const cover=doc.querySelector('#cover');const page=doc.querySelector('.pagedjs_page');const style=getComputedStyle.call(doc.defaultView,cover);return {pages:doc.querySelectorAll('.pagedjs_page').length,text:Array.from(doc.querySelectorAll('.pagedjs_page_content')).map(page=>page.textContent.replace(/\\s+/g,' ').trim()),cv:doc.body.textContent.includes('Biography of Student A'),font:style.fontFamily,size:page?.getBoundingClientRect().width,images:Array.from(doc.querySelectorAll('.pagedjs_pages img')).map(img=>({loaded:img.complete&&img.naturalWidth>0,width:img.width,height:img.height}))}})()`,
  );
const metrics = () => execute(`(() => {
  const doc = document.querySelector("iframe").contentDocument;
  const pages = Array.from(doc.querySelectorAll("[data-page-chrome]"));
  const targets = Array.from(doc.querySelectorAll("[data-print-context] [id]"), node => {
    const rect = node.getBoundingClientRect();
    const page = pages.findIndex(p => p.getBoundingClientRect().bottom > rect.top);
    const origin = pages[page]?.getBoundingClientRect();
    return [node.id, page, rect.x - origin?.x, rect.y - origin?.y, rect.width, rect.height];
  });
  return {pages: pages.length, text: [doc.body.innerText], targets};
})()`);
const stateOfDB = () =>
  execute(
    `new Promise((resolve,reject)=>{const req=indexedDB.open('HighTexDB');req.onerror=()=>reject(req.error);req.onsuccess=async()=>{const db=req.result;const result={};for(const name of db.objectStoreNames){result[name]=await new Promise((yes,no)=>{const request=db.transaction(name).objectStore(name).getAll();request.onsuccess=()=>yes(request.result);request.onerror=()=>no(request.error)});}db.close();resolve(JSON.stringify(result));}})`,
  );
const listStyles = () =>
  execute(`(()=>{
  const doc=document.querySelector('iframe').contentDocument;
  const style=element=>doc.defaultView.getComputedStyle(element);
  const content=doc.querySelector('.editor-pdf-projection');
  return {
    spacing:Object.fromEntries(['h2','h3','p','h4'].map(tag=>[tag,Array.from(content.querySelectorAll('ol:has(+'+tag+')')).map(list=>style(list).marginBottom)])),
    nested:Array.from(content.querySelectorAll('ol ol')).map(list=>style(list).listStyleType),
    heading:style(content.querySelector('ol + h4')).textAlign,
  };
})()`);
const fixture = (category, author, image) => {
  const paragraph = (text) => ({
    type: "paragraph",
    content: [{ type: "text", text }],
  });
  const list = (depth = 1) => ({
    type: "orderedList",
    content: [
      {
        type: "listItem",
        content: [
          paragraph(`List level ${depth}`),
          ...(depth < 4 ? [list(depth + 1)] : []),
        ],
      },
    ],
  });
  const heading = (level) => ({
    type: "heading",
    attrs: { level },
    content: [{ type: "text", text: `Heading ${level}` }],
  });
  const doc = {
    id: "same-local-id",
    title: "Identical preview document",
    altTitle: "Preview comparison",
    category: String(category.id),
    keywords: { indonesian: ["contoh"], english: ["example"] },
    config: {
      statementDate: "2026-10-21T00:00:00.000Z",
      consentDate: "2026-10-21T00:00:00.000Z",
      validityDate: "2026-10-21T00:00:00.000Z",
      intern:
        category.variant === "intern"
          ? {
              onsite_at: "Demo Company",
              validity: "2026-10-21T00:00:00.000Z",
              advisor: { name: "Company Advisor", nip: "INST" },
            }
          : undefined,
    },
    profile: {
      name: author,
      nim: author === "Student A" ? "A001" : "B002",
      advisorName: "Campus Advisor",
      advisorNip: "NIP",
      cv: `<p>Biography of ${author}</p>`,
    },
  };
  const chapters = [
    {
      id: "same-local-id.1",
      content: [
        {
          type: "heading",
          attrs: { level: 1, id: "chapter-one" },
          content: [{ type: "text", text: "PENDAHULUAN" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Document belongs to " },
            { type: "variable", attrs: { name: "name" } },
            { type: "text", text: ". Reference: " },
            { type: "cite", attrs: { cite: "preview-ref" } },
          ],
        },
        { type: "image", attrs: { src: "fixture", width: 120 } },
        list(),
        heading(2),
        list(),
        heading(3),
        list(),
        paragraph("Paragraph following a list"),
        list(),
        heading(4),
      ],
    },
  ];
  const entries = {
    "manifest.json": strToU8(
      JSON.stringify({
        format: "json",
        schema_version: 2,
        version: 2,
        document: {
          id: doc.id,
          title: { id: doc.title, en: doc.altTitle },
          category: doc.category,
          keywords: { id: doc.keywords.indonesian, en: doc.keywords.english },
        },
      }),
    ),
    "files/profile.json": strToU8(JSON.stringify(doc.profile)),
    "files/assets/profile.webp": image,
    "files/config.json": strToU8(JSON.stringify(doc.config)),
    "files/assets/references.json": strToU8(
      JSON.stringify({
        "preview-ref": `@book{preview-ref,author={${author}},title={A shared reference},year={2026},publisher={Demo}}`,
      }),
    ),
    "files/assets/aliases.json": strToU8(
      JSON.stringify([
        { key: doc.id + ".API", value: "Application Programming Interface" },
      ]),
    ),
    "files/chapters/1.json": strToU8(JSON.stringify(chapters[0].content)),
    "files/assets/images/fixture.webp": image,
  };
  return {
    doc,
    chapters,
    file: Array.from(zipSync(entries)),
    image: Array.from(image),
  };
};
const seed = async data => execute(`(async () => {
  const {HighTexDB} = await import('/src/editor/storage/hightex-db.ts');
  const db = new HighTexDB();
  const {doc, chapters, image} = ${js(data)};
  await db.open();
  try {
    await db.transaction("rw", db.tables, async () => {
      for (const table of db.tables) await table.clear();
      for (const key of ["statementDate","consentDate","validityDate"])
        doc.config[key] = new Date(doc.config[key]);
      if (doc.config.intern) doc.config.intern.validity = new Date(doc.config.intern.validity);
      const picture = new Blob([new Uint8Array(image)],{type:"image/webp"});
      doc.profile.picture = picture;
      await db.documents.put(doc);
      await db.chapters.bulkPut(chapters);
      await db.images.put({id:"fixture",documentId:doc.id,createdAt:0,blob:picture});
      await db.cite.put({key:"preview-ref",bib:"@book{preview-ref,author={Student A},title={A shared reference},year={2026},publisher={Demo}}"});
      await db.aliases.put({key:doc.id+".API",documentId:doc.id,value:"Application Programming Interface"});
    });
  } finally { db.close(); }
})()`);

app
  .whenReady()
  .then(async () => {
    {
      const { createServer: createViteServer } = await import("vite");
      const { default: react } = await import("@vitejs/plugin-react");
      const { default: tailwind } = await import("@tailwindcss/vite");
      devServer = await createViteServer({
        configFile: false,
        root: path.resolve(__dirname, "../.."),
        cacheDir: path.join(profilePath, "vite-cache"),
        plugins: [react(), tailwind()],
        resolve: { alias: { "@": path.resolve(__dirname, "../../src") } },
        server: { middlewareMode: true, hmr: false },
        logLevel: "error",
      });
    }
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    win = new BrowserWindow({
      show: false,
      width: 1100,
      height: 900,
      useContentSize: true,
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
    await win.loadURL(`${base}/_preview-check`);
    const image = Buffer.from(
      await execute(
        `(()=>{const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;const ctx=canvas.getContext('2d');ctx.fillStyle='#2277aa';ctx.fillRect(0,0,16,16);return canvas.toDataURL('image/webp').split(',')[1]})()`,
      ),
      "base64",
    );
    if (process.argv.includes("--cloud-advisors")) {
      const category = {
        id: 1,
        name: "thesis",
        variant: "thesis",
        chapters: [{ chapter: "1", title: "PENDAHULUAN" }],
      };
      const a = fixture(category, "Student A", image);
      // An older bound draft has no advisors cached; the archive retains its
      // own original advisor and must not adopt the current server assignment.
      a.doc.profile.advisorName = "";
      a.doc.profile.advisorNip = "";
      await seed(a);
      await execute(`window.categories=${js([category])};window.cloudLocked=true;
        window.cloudAcademic={session:window.cloudSession,serverDocumentId:'server-doc',
          author:{name:'Student A',nim:'A001',advisorName:'Cloud Primary',advisorNip:'PRIMARY-NIP',secondAdvisor:{name:'Cloud Secondary',nip:'SECOND-NIP'}},
          committee:{leader:'Chair',member_1:'Examiner One',member_2:'Examiner Two',kaprodi:{name:'Head',nip:'HEAD'},dekan:{name:'Dean',nip:'DEAN'}}};`);
      const preview = async () => {
        await execute("window.openFrame('/document/same-local-id/print',null)");
        await waitForRender();
        return (await legacyMetrics()).text.join(" ");
      };
      const both = await preview();
      for (const value of [
        "Pembimbing Pertama",
        "Pembimbing Kedua",
        "Cloud Primary",
        "PRIMARY-NIP",
        "Cloud Secondary",
        "SECOND-NIP",
      ])
        assert.ok(both.includes(value), `Cloud preview missing ${value}`);
      await execute(`window.cloudAcademic.author.advisorName='Updated Primary';
        delete window.cloudAcademic.author.secondAdvisor;`);
      const single = await preview();
      assert.ok(single.includes("Updated Primary"));
      assert.ok(!single.includes("Cloud Primary"));
      assert.ok(!single.includes("Cloud Secondary"));
      assert.ok(!single.includes("Pembimbing Kedua"));
      await execute("window.cloudOffline=true");
      const offline = await preview();
      assert.ok(offline.includes("Updated Primary"));
      await execute("window.cloudOffline=false;window.cloudLocked=false");
      const local = fixture(category, "Student A", image);
      await seed(local);
      const loads = await execute("window.academicLoads");
      assert.ok((await preview()).includes("Campus Advisor"));
      assert.equal(await execute("window.academicLoads"), loads);
      const before = await stateOfDB();
      await execute(`window.cloudLocked=true;window.openFrame('/submission/print/same-local-id?request=cloud-archive',{
        file:new Uint8Array(${js(local.file)}),source:{kind:'local',filename:'archive.hightex'}})`);
      await waitForRender();
      const archive = (await metrics()).text.join(" ");
      assert.ok(archive.includes("Campus Advisor"));
      assert.ok(!archive.includes("Updated Primary"));
      assert.equal(await execute("window.academicLoads"), loads);
      assert.equal(await stateOfDB(), before);
      console.log(
        JSON.stringify({
          cloudAdvisors: "passed",
          emptyCacheRefreshed: true,
          bothAdvisorsRendered: true,
          changedAssignmentRefreshed: true,
          offlineCacheRetained: true,
          localAndArchiveIsolated: true,
          artifacts: profilePath,
        }),
      );
      return;
    }
    for (const variant of ["thesis", "proposal", "intern"]) {
      const category = {
        id: 1,
        name: variant,
        variant,
        chapters: [{ chapter: "1", title: "PENDAHULUAN" }],
      };
      await execute(`window.categories=${js([category])}`);
      const a = fixture(category, "Student A", image);
      await seed(a);
      await execute(`window.openFrame('/submission/print/same-local-id?request=draft',{draft:${js(a.doc)},picture:${js(a.image)}})`);
      await waitForRender();
      const draft = await metrics();
      const draftLists = await listStyles();
      const draftImage = await win.webContents.capturePage();
      const before = await stateOfDB();
      await execute(
        `window.openFrame('/submission/print/same-local-id?request=fixture-a',{file:new Uint8Array(${js(a.file)}),source:{kind:'local',filename:'a.hightex'}})`,
      );
      await waitForRender();
      const snapshot = await metrics();
      const snapshotLists = await listStyles();
      assert.deepEqual(
        snapshotLists,
        draftLists,
        `${variant} review list styles differ`,
      );
      for (const [tag, expected] of Object.entries({
        h2: 16 / 3,
        h3: 16 / 3,
        p: 8,
        h4: 8,
      })) {
        assert.ok(
          snapshotLists.spacing[tag].length > 0,
          `${variant} missing list before ${tag}`,
        );
        for (const margin of snapshotLists.spacing[tag])
          assert.ok(
            Math.abs(parseFloat(margin) - expected) < 0.01,
            `${variant} list spacing before ${tag}: ${margin}`,
          );
      }
      assert.equal(snapshotLists.heading, "justify");
      assert.ok(
        snapshotLists.nested.every(
          (type, index) =>
            type === ["lower-alpha", "decimal", "lower-alpha"][index % 3],
        ),
      );
      const snapshotImage = await win.webContents.capturePage();
      assert.deepEqual(snapshot, draft, `${variant} page text/layout differ`);
      assert.equal(
        await stateOfDB(),
        before,
        "Snapshot modified draft storage",
      );
      const pixelIdentical = draftImage
        .toBitmap()
        .equals(snapshotImage.toBitmap());
      writeFileSync(
        path.join(profilePath, `${variant}-draft.png`),
        draftImage.toPNG(),
      );
      writeFileSync(
        path.join(profilePath, `${variant}-snapshot.png`),
        snapshotImage.toPNG(),
      );
      assert.ok(snapshot.pages > 1 && snapshot.targets.length > 0);
      const b = fixture(category, "Student B", image);
      await execute(
        `window.openFrame('/submission/print/same-local-id?request=fixture-b',{file:new Uint8Array(${js(b.file)}),source:{kind:'local',filename:'b.hightex'}})`,
      );
      await waitForRender();
      const text = await execute(
        `document.querySelector('iframe').contentDocument.body.textContent`,
      );
      assert.ok(text.includes("Student B"));
      assert.ok(!text.includes("Student A"));
      assert.equal(
        await stateOfDB(),
        before,
        "Second snapshot modified draft storage",
      );
      console.log(
        JSON.stringify({
          variant,
          pages: snapshot.pages,
          targets: snapshot.targets.length,
          pixelIdentical,
          draftStorageUnchanged: true,
          secondAuthorIsolated: true,
          listSpacingAndNumberingMatch: true,
        }),
      );
    }
    {
      await win.loadURL(`${base}/_viewer-check`);
      const started = Date.now();
      while (!(await execute('typeof window.mountViewer === "function"'))) {
        if (Date.now() - started > 30000)
          throw Error("Viewer module failed to load");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const category = {
        id: 1,
        name: "thesis",
        variant: "thesis",
        chapters: [{ chapter: "1", title: "PENDAHULUAN" }],
      };
      await execute(`window.categories=${js([category])}`);
      const a = fixture(category, "Student A", image);
      await execute(`window.mountViewer(${js(a.file)})`);
      await waitForRender();
      assert.equal(
        await execute(
          `document.querySelector('iframe').contentDocument.body.style.zoom`,
        ),
        "",
      );
      assert.equal(
        await execute(`Boolean(document.querySelector('.animate-pulse'))`),
        false,
        "Viewer loading overlay never dismissed",
      );
      assert.ok(
        (
          await execute(
            `document.querySelector('iframe').contentDocument.body.textContent`,
          )
        ).includes("Biography of Student A"),
      );
      const pages = await execute(
        `document.querySelector('iframe').contentDocument.querySelectorAll('[data-page-chrome]').length`,
      );
      await execute(
        `document.querySelector('[role="slider"]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));`,
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      assert.equal(
        await execute(
          `document.querySelector('iframe').contentDocument.body.style.zoom`,
        ),
        "",
      );
      assert.equal(
        await execute(
          `document.querySelector('iframe').contentDocument.querySelectorAll('[data-page-chrome]').length`,
        ),
        pages,
      );
      writeFileSync(
        path.join(profilePath, "actual-viewer.png"),
        (await win.webContents.capturePage()).toPNG(),
      );
      console.log(
        JSON.stringify({
          actualViewer: "passed",
          loadingDismissed: true,
          documentZoomAbsent: true,
          zoomPreservesPagination: true,
        }),
      );
    }
    console.log(JSON.stringify({ artifacts: profilePath }));
  })
  .then(async () => {
    win?.destroy();
    server.close();
    await devServer?.close();
    app.exit(0);
  })
  .catch(async (error) => {
    console.error(error.stack ?? String(error));
    win?.destroy();
    server.close();
    await devServer?.close();
    app.exit(1);
  });
