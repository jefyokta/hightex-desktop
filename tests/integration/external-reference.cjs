// Bounded native UI/IPC/IndexedDB fixture. OS protocol launch and Chrome APIs are simulated.
const { app, BrowserWindow, ipcMain, protocol } = require("electron");
const { createServer } = require("node:http");
const {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  existsSync,
} = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const artifacts = mkdtempSync(
  path.join(os.tmpdir(), "hightex-external-reference-"),
);
app.setPath("userData", artifacts);
app.disableHardwareAcceleration();
protocol.registerSchemesAsPrivileged([
  {
    scheme: "hightex",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
const host = require(process.env.HIGHTEX_REFERENCE_HOST);
let vite, server, win, extension, connector, connectorPort;
let pending = [];
const inbox = new host.ExternalReferenceInbox({
  get: () => pending,
  set: (value) => {
    pending = value;
  },
});
const profile = { id: "fixture", name: "Fixture Workspace", type: "local" };
host.WorkspaceRuntime.profile = profile;
const deadline = setTimeout(() => {
  console.error("External-reference fixture deadline");
  app.exit(1);
}, 60000);
deadline.unref();
const html = `<!doctype html><html><body><div id="root"></div><script type="module">
import React from 'react';import {createRoot} from 'react-dom/client';
import {ExternalReferenceDialog} from '/src/components/citation/external-reference-dialog.tsx';
import {ConfigContextProvider} from '/src/context/config-context.tsx';
import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
import {useReferenceCatalog} from '/src/hooks/use-reference-catalog.ts';
import '/src/App.css';
window.db=HighTexDB.getInstance();await db.open();await db.cite.clear();
window.failWrite=()=>{throw Error('Fixture write failed')};
window.fail=()=>db.cite.hook('creating',failWrite);window.recover=()=>db.cite.hook('creating').unsubscribe(failWrite);
function Library(){const {citations}=useReferenceCatalog();return React.createElement('div',{'data-library':true},citations.map(c=>React.createElement('p',{key:c.getId()},c.getTitle())))}
createRoot(document.getElementById('root')).render(React.createElement(React.StrictMode,null,React.createElement(ConfigContextProvider,null,React.createElement(ExternalReferenceDialog),React.createElement(Library))));
</script></body></html>`;
const sourceHtml =
  '<html><head><meta name="citation_title" content="研究 from a rendered page"><meta name="citation_author" content="Doe, Jane"><meta name="citation_journal_title" content="Research Journal"><meta name="citation_publication_date" content="2026/04/05"></head><body></body></html>';
const chromeShim = `<script>
window.sent=[];window.copied=[];const source=new DOMParser().parseFromString(${JSON.stringify(sourceHtml)},'text/html');
const listeners=new Set();const storage={};const library=[];
window.chrome={runtime:{id:'fixture',getURL:path=>'chrome-extension://fixture/'+path,sendMessage:async message=>{
 if(message.action==='connector:desktop:status'){const r=await fetch('/connector-status');return{ok:true,data:await r.json()};}
 if(message.action==='connector:desktop:save'){let saved=0;for(const id of message.ids){const record=library.find(item=>item.id===id);const r=await fetch('/connector-save',{method:'POST',body:JSON.stringify({id,bibtex:record.bibtex})});const receipt=await r.json();if(receipt.state!=='saved')return{ok:true,data:{saved,queued:receipt.retryable?1:0,errors:receipt.retryable?[]:[receipt.error]}};Object.assign(record,{delivery:'saved',desktopKey:receipt.key,workspaceId:receipt.workspaceId,workspaceName:receipt.workspaceName,savedAt:receipt.savedAt});sent.push(receipt);saved++;}return{ok:true,data:{saved,queued:0,errors:[]}};}
 if(message.action==='connector:library:list')return{ok:true,data:[...library]};
 if(message.action==='connector:library:save'){
  const input=JSON.parse(JSON.stringify(message.data));let record=library.find(record=>record.id===input.id||record.bibtex===input.bibtex);
  if(!record){record={id:crypto.randomUUID(),createdAt:Date.now()};library.push(record)}
  Object.assign(record,{sourceUrl:'',collection:'',tags:[],starred:false,delivery:'local'},record,input,{updatedAt:Date.now()});
  return{ok:true,data:[{...record}]};
 }
 if(message.action==='connector:capture'){
  const task={id:crypto.randomUUID(),status:'done',sourceUrl:'https://publisher.example/research',tabId:7,createdAt:Date.now(),bibtex:'@article{fixture,title={研究 from a rendered page},author={Doe, Jane},year={2026},journal={Research Journal}}',error:''};
  await window.chrome.storage.local.set({'connector.capture.v1':task});return{ok:true,data:{}};
 }
 return{ok:false,error:'Fixture action unavailable'};
}},tabs:{query:async()=>[{id:7,title:'Tab title',url:'https://publisher.example/research'}],create:async({url})=>{sent.push(url);const r=await fetch('/deliver',{method:'POST',body:url});if(!r.ok)throw Error(await r.text());return{id:8}}},
scripting:{executeScript:async({func})=>[{result:func(source,'https://publisher.example/research')}]},
storage:{local:{get:async keys=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(key=>key in storage).map(key=>[key,storage[key]])),remove:async keys=>{for(const key of Array.isArray(keys)?keys:[keys])delete storage[key]},set:async patch=>{for(const[key,value]of Object.entries(patch)){const oldValue=storage[key];storage[key]=value;listeners.forEach(fn=>fn({[key]:{oldValue,newValue:value}},'local'))}}},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}};
Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});
</script>`;
async function execute(code, window = win) {
  return window.webContents.executeJavaScript(
    `(async()=>await eval(${JSON.stringify(code)}))()`,
    true,
  );
}
async function until(code, window = win) {
  const start = Date.now();
  while (Date.now() - start < 10000) {
    if (await execute(`Boolean(${code})`, window)) return;
    await new Promise((resolve) => setTimeout(resolve, 35));
  }
  throw Error(`Timed out: ${code}`);
}
async function click(selector, window = win) {
  await execute(
    `document.querySelector(${JSON.stringify(selector)}).click()`,
    window,
  );
}
async function input(name, value) {
  await execute(
    `(()=>{const el=document.querySelector('[data-reference-edit] [name="${name}"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
  );
}
async function screenshot(name, window = win) {
  await execute(
    "Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))).then(()=>undefined)",
    window,
  );
  writeFileSync(
    path.join(artifacts, name),
    (await window.webContents.capturePage()).toPNG(),
  );
}
app
  .whenReady()
  .then(async () => {
    const project = path.resolve(__dirname, "../..");
    const extensionRoot =
      process.env.HIGHTEX_CHROME_EXTENSION ||
      path.resolve(project, "../hightex-ext");
    server = createServer(async (req, res) => {
      if (req.url === "/") {
        res.setHeader("content-type", "text/html");
        res.end(await vite.transformIndexHtml("/", html));
      } else if (req.url === "/extension") {
        res.setHeader("content-type", "text/html");
        res.end(
          readFileSync(
            path.join(extensionRoot, "dist/index.html"),
            "utf8",
          ).replace("<head>", "<head>" + chromeShim),
        );
      } else if (req.url === "/connector-status") {
        const r = await fetch(
          "http://127.0.0.1:" + connectorPort + "/v1/status",
          { headers: { "X-HighTex-Connector": "a".repeat(32) } },
        );
        const data = await r.json();
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            state: data.state === "ready" ? "connected" : data.state,
            workspace: data.workspace,
          }),
        );
      } else if (req.url === "/connector-save") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const input = JSON.parse(body);
        const status = await (
          await fetch("http://127.0.0.1:" + connectorPort + "/v1/status", {
            headers: { "X-HighTex-Connector": "a".repeat(32) },
          })
        ).json();
        const result = await fetch(
          "http://127.0.0.1:" + connectorPort + "/v1/references",
          {
            method: "POST",
            headers: {
              "X-HighTex-Connector": "a".repeat(32),
              Authorization: "Bearer " + status.token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              id: input.id,
              workspaceId: profile.id,
              reference: { format: "bibtex", bibtex: input.bibtex },
            }),
          },
        );
        res.statusCode = result.status;
        res.setHeader("content-type", "application/json");
        res.end(await result.text());
      } else if (req.url === "/deliver") {
        let link = "";
        for await (const chunk of req) link += chunk;
        try {
          inbox.enqueue(profile.id, host.parseExternalReferenceLink(link));
          win.webContents.send("external-references:changed");
          res.end("queued");
        } catch (error) {
          res.statusCode = 400;
          res.end(error.message);
        }
      } else if (
        /\.(?:js|css|svg|woff2|png)$/.test(req.url) &&
        existsSync(path.join(extensionRoot, "dist", path.basename(req.url)))
      ) {
        const file = path.join(extensionRoot, "dist", path.basename(req.url));
        try {
          res.setHeader(
            "content-type",
            file.endsWith(".css")
              ? "text/css"
              : file.endsWith(".svg")
                ? "image/svg+xml"
                : file.endsWith(".woff2")
                  ? "font/woff2"
                  : file.endsWith(".png")
                    ? "image/png"
                    : "text/javascript",
          );
          res.end(readFileSync(file));
        } catch {
          res.writeHead(404);
          res.end();
        }
      } else
        vite.middlewares(req, res, () => {
          res.writeHead(404);
          res.end();
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    vite = await (
      await import("vite")
    ).createServer({
      configFile: false,
      root: project,
      cacheDir: path.join(artifacts, "vite"),
      plugins: [
        (await import("@vitejs/plugin-react")).default(),
        (await import("@tailwindcss/vite")).default(),
      ],
      resolve: { alias: { "@": path.join(project, "src") } },
      server: {
        middlewareMode: true,
        hmr: {
          server,
          host: "127.0.0.1",
          protocol: "ws",
          clientPort: server.address().port,
        },
      },
      logLevel: "error",
    });
    protocol.handle("hightex", async (request) => {
      const url = new URL(request.url);
      return fetch(origin + url.pathname + url.search);
    });
    const preload = path.join(artifacts, "preload.cjs");
    writeFileSync(
      preload,
      `const{contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('externalReferences',{pending:()=>ipcRenderer.invoke('external-references:pending'),dismiss:id=>ipcRenderer.invoke('external-references:dismiss',id),complete:(id,result)=>ipcRenderer.invoke('external-references:complete',id,result),onChange:fn=>{const cb=()=>fn();ipcRenderer.on('external-references:changed',cb);return()=>ipcRenderer.removeListener('external-references:changed',cb)}});
contextBridge.exposeInMainWorld('workspaces',{state:async()=>({activeId:'fixture',profiles:[${JSON.stringify(profile)}]}),onChange:()=>()=>{}});
contextBridge.exposeInMainWorld('config',{get:()=>({language:'en',theme:'light'}),ready:async()=>({language:'en',theme:'light'}),onChange:()=>()=>{}});`,
    );
    win = new BrowserWindow({
      show: false,
      width: 1000,
      height: 850,
      webPreferences: {
        preload,
        contextIsolation: true,
        backgroundThrottling: false,
      },
    });
    host.registerExternalReferenceHandlers({
      window: win,
      externalReferences: inbox,
    });
    connector = new host.ReferenceConnectorServer({
      status: () => ({ state: "ready", workspace: profile }),
      save: async (request) => {
        const receipt = inbox.saved(
          request.workspaceId,
          request.id,
          request.reference,
        );
        if (receipt) return receipt;
        inbox.enqueue(request.workspaceId, request.reference, {
          id: request.id,
          save: true,
        });
        win.webContents.send("external-references:changed");
        return inbox.wait(request.workspaceId, request.id, 5000);
      },
    });
    connectorPort = await connector.start(0);
    const errors = [];
    win.webContents.on("console-message", (event) => {
      if (event.level === "error") errors.push(event.message);
    });
    inbox.enqueue(
      profile.id,
      host.validateExternalReference({
        title: "Incomplete source 日本語",
        url: "https://example.org/source",
      }),
    );
    await win.loadURL("hightex://profile.fixture/");
    await until('document.querySelector("[data-reference-edit]")');
    assert.equal(await execute("db.cite.count()"), 0);
    assert(
      await execute(
        'document.querySelector("[data-external-reference]").textContent.includes("Fixture Workspace")',
      ),
    );
    await input("year", "2026");
    await click("[data-reference-edit] button[type=submit]");
    await until('document.querySelector("[data-reference-edit] [role=alert]")');
    assert.equal(pending.length, 1);
    await execute(
      "document.querySelector('[data-reference-names=\"authors\"] button').click()",
    );
    await until(
      "document.querySelector('[data-reference-names=\"authors\"] input')",
    );
    await execute(
      '(()=>{const el=document.querySelector(\'[data-reference-names="authors"] input\');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"Research Group");el.dispatchEvent(new Event("input",{bubbles:true}))})()',
    );
    await execute("fail();void 0");
    await click("[data-reference-edit] button[type=submit]");
    await until(
      'document.querySelector("[data-reference-edit] [role=alert]")?.textContent.includes("Fixture write failed")',
    );
    assert.equal(await execute("db.cite.count()"), 0);
    assert.equal(pending.length, 1);
    await execute("recover();void 0");
    await screenshot("desktop-review.png");
    await click("[data-reference-edit] button[type=submit]");
    await until('!document.querySelector("[data-external-reference]")');
    assert.equal(await execute("db.cite.count()"), 1);
    assert.equal(pending.length, 0);
    await until(
      'document.querySelector("[data-library]").textContent.includes("日本語")',
    );
    extension = new BrowserWindow({
      show: false,
      width: 420,
      height: 600,
      useContentSize: true,
      webPreferences: { contextIsolation: true, backgroundThrottling: false },
    });
    extension.webContents.on("console-message", (event) => {
      if (event.level === "error") errors.push(event.message);
    });
    await extension.loadURL(origin + "/extension");
    await until(
      'document.querySelector("[name=title]")?.value.includes("研究")',
      extension,
    );
    await click(".segmented button:nth-child(2)", extension);
    await until('!document.querySelector("textarea").readOnly', extension);
    await execute(
      '(()=>{const el=document.querySelector("textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,el.value.replace("rendered page","reviewed page"));el.dispatchEvent(new Event("input",{bubbles:true}))})()',
      extension,
    );
    await until(
      'document.querySelector("textarea").value.includes("reviewed page")',
      extension,
    );
    await until(
      'storage["connector.editor.v2"].bibtex.includes("reviewed page")',
      extension,
    );
    await screenshot("extension.png", extension);
    await execute(
      'window.autoReviewCount=0;window.autoObserver=new MutationObserver(()=>{if(document.querySelector("[data-reference-edit]"))autoReviewCount++});autoObserver.observe(document.body,{childList:true,subtree:true});void 0',
    );
    await until(
      '!document.querySelector("[data-send-desktop]").disabled',
      extension,
    );
    await click("[data-send-desktop]", extension);
    await until("sent.length===1", extension);
    assert.equal(await execute("db.cite.count()"), 2);
    assert.equal(await execute("autoReviewCount"), 0);
    await execute("autoObserver.disconnect();void 0");
    assert.equal(
      await execute('!!document.querySelector("[data-external-reference]")'),
      false,
    );
    assert(
      (await execute("db.cite.toArray()")).some((record) =>
        record.bib.includes("reviewed page"),
      ),
    );
    await click('[aria-label="Salin BibTeX"]', extension);
    await until("copied.length===1", extension);
    assert((await execute("copied[0]", extension)).includes("研究"));
    const delivered = await execute("sent[0]", extension);
    const receipt = await fetch(origin + "/connector-save", {
      method: "POST",
      body: JSON.stringify({
        id: delivered.id,
        bibtex: await execute("library[0].bibtex", extension),
      }),
    });
    assert.equal((await receipt.json()).state, "saved");
    assert.equal(await execute("db.cite.count()"), 2);
    inbox.enqueue(
      profile.id,
      host.validateExternalReference({
        title: "Cancelled source",
        url: "https://example.org/cancel",
      }),
    );
    win.webContents.send("external-references:changed");
    await until('document.querySelector("[data-reference-edit]")');
    win.setSize(420, 740);
    await until("innerWidth===420");
    await screenshot("desktop-narrow.png");
    assert(
      await execute(
        '(()=>{const r=document.querySelector("[data-reference-edit] button[type=submit]").getBoundingClientRect();return r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth})()',
      ),
    );
    await click("[data-reference-edit] footer button[type=button]");
    await until('!document.querySelector("[data-external-reference]")');
    assert.equal(await execute("db.cite.count()"), 2);
    assert.equal(pending.length, 0);
    await execute("fail();void 0");
    const retryBody = JSON.stringify({
      id: "automatic-retry",
      bibtex:
        "@article{retry,title={Automatic retry},author={Writer},year={2026}}",
    });
    const failed = await fetch(origin + "/connector-save", {
      method: "POST",
      body: retryBody,
    });
    assert.equal(failed.status, 503);
    assert.equal(await execute("db.cite.count()"), 2);
    await execute("recover();void 0");
    const retried = await fetch(origin + "/connector-save", {
      method: "POST",
      body: retryBody,
    });
    assert.equal((await retried.json()).state, "saved");
    assert.equal(await execute("db.cite.count()"), 3);
    assert.equal(
      await execute('!!document.querySelector("[data-external-reference]")'),
      false,
    );
    assert.equal(pending.length, 0);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        result: "PASS",
        artifacts,
        scope:
          "cold-start queue, review before persistence, required metadata, failure/retry, real main IPC and IndexedDB, live catalog, Unicode, one-click extension capture/edit/copy/save via actual loopback server, main IPC and IndexedDB with zero second form, confirmed receipt, lost/repeated acknowledgement and automatic storage failure/retry, legacy cancellation and narrow bounds; real Chrome/OS handoff untested",
      }),
    );
  })
  .catch(async (error) => {
    console.error(error);
    console.error(
      JSON.stringify({
        artifacts,
        pending: pending.map((item) => ({ id: item.id, save: item.save })),
        popupError:
          extension && !extension.isDestroyed()
            ? await execute(
                'document.querySelector("[role=alert]")?.textContent',
                extension,
              ).catch(() => null)
            : null,
        desktopError:
          win && !win.isDestroyed()
            ? await execute(
                'document.querySelector("[role=alert]")?.textContent',
              ).catch(() => null)
            : null,
      }),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    clearTimeout(deadline);
    extension?.destroy();
    win?.destroy();
    await vite?.close();
    await connector?.stop();
    server?.close();
    app.exit(process.exitCode || 0);
  });
