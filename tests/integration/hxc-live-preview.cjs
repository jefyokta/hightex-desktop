// Isolated workspace, real preload, session, renderer, viewer and native print.
const { app, BrowserWindow, ipcMain } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { createServer } = require("node:http");
const ts = require("typescript");
const { categoryFixtureFiles } = require("../helpers/category-archive.cjs");
const { previewHtml } = require("../../tooling/vscode-hxc/viewer.cjs");
const root = path.resolve(__dirname, "../..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "hightex-hxc-live-"));
const file = name => path.join(temp, name);
app.setPath("userData", file("user"));
app.disableHardwareAcceleration();
const write = (name, data) => fs.writeFileSync(file(name), data);
const json = name => JSON.parse(fs.readFileSync(file(name), "utf8"));
let cli, cliError;
const wait = async (test, label) => {
  const end = Date.now() + 25000;
  while (!await test()) {
    if (cliError) throw cliError;
    if (Date.now() > end) throw Error("Timed out waiting for " + label);
    await new Promise(resolve => setTimeout(resolve, 15));
  }
};
const html = `<!doctype html><html><body><div id="root"></div><script type="module">
import React from 'react';
import {createRoot} from 'react-dom/client';
import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
import {HxcLivePreview} from '/src/document-export/hxc-live-preview.tsx';
import {captureDocumentPDF} from '/src/document-export/capture.ts';
import {installPDFSnapshot} from '/src/document-export/print/install-snapshot.ts';
import {CategoryFormat} from '/src/document-engine/category/index.ts';
import '/src/App.css';import '/src/css/editor.css';import 'katex/dist/katex.css';
const db=HighTexDB.getInstance();
await db.open();
await db.documents.put({id:'demo',title:'Fixture',altTitle:'',category:'1',keywords:{indonesian:[],english:[]},config:{}});
const content=Array.from({length:36},(_,i)=>({type:'paragraph',attrs:{id:'p'+i},content:[{type:'text',text:'Marker'+i+' '+ 'Word '.repeat(32)}]}));
content.unshift({type:'heading',attrs:{id:'first',level:1},content:[{type:'text',text:'Heading'}]});
await db.chapters.put({id:'demo.1',content});
const root=document.getElementById('root');
createRoot(root).render(React.createElement(HxcLivePreview,{id:'demo',token:new URLSearchParams(location.search).get('printRequest'),watermark:true}));
window.compare=async (bytes,identity)=>{
  const signal=new AbortController().signal;
  const format=await CategoryFormat.read(new Uint8Array(bytes),identity);
  const snapshot=await captureDocumentPDF('demo',signal,undefined,{watermark:true},format);
  window.snapshot=snapshot;
  await installPDFSnapshot(document.body.appendChild(document.createElement('div')),snapshot,signal);
  return {sections:snapshot.sections,views:snapshot.projection.views,contexts:snapshot.projection.contexts};
};
</script></body></html>`;

let server, vite, renderer;
async function run() {
  const { createServer: serve } = await import("vite");
  vite = await serve({
    root, configFile: false, ssr: { noExternal: ["tjsn-parser"] }, cacheDir: file("cache"),
    plugins: [(await import("@vitejs/plugin-react")).default(), (await import("@tailwindcss/vite")).default()],
    resolve: { alias: { "@": path.join(root, "src") } },
    server: { middlewareMode: true, hmr: false }, logLevel: "error",
  });
  server = createServer(async (req, res) => {
    if (!req.url.startsWith("/document/") || req.url.includes("html-proxy")) return vite.middlewares(req, res);
    res.setHeader("content-type", "text/html");
    res.end(await vite.transformIndexHtml(req.url, html));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  // Keep Electron's native WebFrameMain wrappers in the main realm.
  const service = ts.transpileModule(fs.readFileSync(path.join(root,"electron/service/hxc-preview.ts"),"utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const input = await vite.ssrLoadModule("/electron/utilities/category-preview-input.ts");
  const preload = fs.readFileSync(path.join(root, "electron/preload/index.ts"), "utf8");
  write("preload.cjs", ts.transpileModule(preload, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText);
  ipcMain.handle("profile:get", () => ({ name:"Writer",nim:"001",advisorName:"Advisor",advisorNip:"002",cv:"",isCloud:false }));
  ipcMain.handle("profile:picture", () => false);
  ipcMain.handle("config:get", () => ({language:"en"}));
  const owner = new BrowserWindow({ show:false, width:760, height:850, webPreferences:{backgroundThrottling:false} });
  const execute = code => owner.webContents.executeJavaScript(code);
  app.on("browser-window-created", (_, win) => {
    renderer = win;
    win.webContents.on("console-message", (details) => {
      if (details.level === "error") console.error(details.message.slice(0,500));
    });
  });
  const dependencies = {
    electron: { BrowserWindow }, "node:crypto":require("node:crypto"), "node:fs":fs,
    "node:path":path,"node:os":os,
    "../../src/exception/error-description":await vite.ssrLoadModule("/src/exception/error-description.ts"),
    "../main/application":{Application:{instance:{
      preloadEntry:file("preload.cjs"), resolveRendererUrl:route=>"http://127.0.0.1:"+server.address().port+"/"+route,
    }}},
    "../workspaces/runtime":{WorkspaceRuntime:{profile:{id:"fixture"}}},
    "../windows/editor-window":{EditorWindow:{flush:async()=>{}}},
    "../utilities/category-preview-input":input,
    "./cli-service":{
      CLIService:class {async getDocuments(){return [{id:"demo"}]}},
      writeCliResult(pathname, value){ fs.writeFileSync(pathname,JSON.stringify(value)); },
    },
  };
  const api = {};
  new Function("require", "exports", service)(key => dependencies[key], api);
  const { startHxcPreview } = api;
  const source = file("source");
  for (const [name, bytes] of Object.entries(categoryFixtureFiles())) {
    fs.mkdirSync(path.dirname(path.join(source,name)), {recursive:true});
    write("source/"+name,bytes);
  }
  write("preview.html",previewHtml().replace("const initialFrame =",`
    window.events=[];
    function acquireVsCodeApi(){return {postMessage:m=>events.push(m),setState(){},getState(){}}}
    const initialFrame =`));
  await owner.loadFile(file("preview.html"));
  // Only intercept OS URL dispatch. Exercise real stdin, child process, file
  // watching, session ownership and the manual compile request boundary.
  const bridge = `
    import {runHxcCli} from "./tooling/hxc.ts";
    process.exitCode = await runHxcCli(["dev", ${JSON.stringify(source)}, "--document=demo",
      "--preview=html", "--json", "--watermark", ${JSON.stringify("--out="+file("live.json"))}],
      {openUrl:url=>console.log(JSON.stringify({url}))});
  `;
  cli = spawn("bun", ["-e",bridge], {cwd:root, stdio:["pipe","pipe","pipe"]});
  const messages = [], requests = [];
  let original, directory;
  cli.on("error", error => { cliError = error; });
  cli.stderr.on("data",data=>{ if(!messages.length) console.error(String(data)); });
  createInterface({ input:cli.stdout }).on("line", async line => {
    try {
      const event = JSON.parse(line);
      if (!event.url) return void messages.push(event);
      const requestPath = Buffer.from(new URL(event.url).pathname.split("/").pop(),"base64url").toString();
      const request = JSON.parse(fs.readFileSync(requestPath, "utf8"));
      requests.push(request);
      if (request.command === "preview") {
        directory = path.dirname(request.resultPath);
        await startHxcPreview(request,owner);
        original = renderer;
      }
    } catch (error) { cliError = error; }
  });
  const command = action => cli.stdin.write(JSON.stringify(action)+"\n");
  const render = code => renderer.webContents.executeJavaScript(code);
  const send = async data => execute("window.postMessage("+JSON.stringify(data)+", '*')");
  async function paint(revision, partial) {
    const name = partial ? "live.json.partial" : "live.json";
    await wait(() => {
      const failure = messages.find(m=>m.type==="error" && m.revision===revision);
      if (failure) throw Error(JSON.stringify(failure));
      return messages.some(m=>m.type==="frame" && m.revision===revision && m.partial===partial);
    }, name);
    const frame = json(name);
    await send({type:"frame",frame,revision});
    await wait(async () => {
      const error = await execute('document.querySelector("pre").textContent');
      if (error && await execute('!document.querySelector("pre").hidden')) throw Error(error);
      return execute(`events.some(e=>e.type==="paint"&&e.revision===${revision}&&e.partial===${partial})`);
    }, "viewer paint");
    return frame;
  }
  await paint(1,true);
  const first = await paint(1,false);
  const chapter = first.sections.find(s=>s.pages>1);
  assert(chapter);
  await execute(`picker.value=${JSON.stringify(chapter.id)}; picker.onchange(); $("#next").click(); $("#plus").click();`);
  const saved = await execute('[picker.value,$("#page").textContent,$("#zoom").textContent]');
  command({type:"section",id:chapter.id});
  const before = Date.now();
  write("source/section.html","<section>Changed cover</section>");

  const quick = await paint(2,true);
  const sectionMs = Date.now()-before;
  const full = await paint(2,false);
  assert(full.html.includes("Changed cover"));
  const htmlMs = Date.now()-before;
  assert.equal(quick.sections[0].id,chapter.id);
  assert.deepEqual(await execute('[picker.value,$("#page").textContent,$("#zoom").textContent]'),saved);
  assert.equal(await execute('visible.frame.contentDocument.compatMode'),"CSS1Compat");
  assert.equal(await execute('visible.frame.sandbox.value'),"allow-same-origin");
  if (process.env.HXC_FIXTURE_OUTPUT)
    fs.writeFileSync(process.env.HXC_FIXTURE_OUTPUT+".png", (await owner.webContents.capturePage()).toPNG());
  const valid = fs.readFileSync(file("source/format.json"));
  write("source/format.json","{");
  await wait(()=>messages.some(e=>e.type==="error"), "source error");
  const issue = messages.find(e=>e.type==="error");
  assert.equal(issue.revision,3);
  await send({type:"error",revision:3,message:issue.error.message});
  await wait(()=>execute('!$("pre").hidden'),"error status");
  assert.equal(await execute('visible.data.revision'),2);
  write("source/format.json",valid);

  await send({type:"updating",revision:4});
  await paint(4,false);
  assert.equal(renderer,original);
  assert.equal(requests.length,1);
  await execute('$("#pdf").click()');
  command(await execute("events.at(-1)"));
  await wait(()=>requests.length===2,"manual PDF");
  const compile = requests[1];
  assert.equal(compile.command,"compile");
  assert.equal(compile.output,file("live.pdf"));
  assert.equal(compile.watermark,true);
  const archive = await input.resolveCategoryPreviewInput(source);
  const start = Date.now();
  const pdf = await render(`window.compare(${JSON.stringify([...archive.bytes])},${JSON.stringify(archive.identity)})`);
  assert.deepEqual(pdf.views,full.projection.views);
  assert.deepEqual(pdf.contexts,full.projection.contexts);
  assert.deepEqual(pdf.sections,full.sections.map(({title,...section})=>section));
  const captureMs = Date.now()-start;
  const rects = `doc=>{
    const viewport=doc.querySelector('[data-print-viewport]');
    const box=viewport.getBoundingClientRect();
    const walker=doc.createTreeWalker(viewport,4);
    const items=[];
    while(walker.nextNode()){
      const node=walker.currentNode, range=doc.createRange();range.selectNodeContents(node);
      for(const rect of range.getClientRects()) if(rect.bottom>box.top&&rect.top<box.bottom)
        items.push([node.data,rect.left-box.left,rect.top-box.top,rect.width,rect.height]);
    }
    return items;
  }`;
  let lines=0;
  let printMs = 0;
  for (let i=0; i<pdf.views.length; i++) {
    const expected=await render(`editorPDFViewport.select(${i},snapshot.fingerprint);(${rects})(document)`);
    const actual=await execute(`go(${i+1});(${rects})(visible.frame.contentDocument)`);
    assert.deepEqual(actual,expected,"Page "+(i+1));
    lines+=actual.length;
    const printStart = Date.now();
    const bytes=await renderer.webContents.printToPDF({preferCSSPageSize:true,printBackground:true,pageRanges:"1"});
    printMs += Date.now()-printStart;
    assert(bytes.length>1000);
  }
  console.log({sectionMs,htmlMs,captureMs,printMs,pages:pdf.views.length,lines});
  if (process.env.HXC_FIXTURE_OUTPUT) fs.copyFileSync(file("live.json"),process.env.HXC_FIXTURE_OUTPUT);
  fs.writeFileSync(compile.resultPath,JSON.stringify({ok:true,output:compile.output}));
  await wait(()=>messages.some(e=>e.type==="pdf"),"manual PDF result");
  cli.kill();
  await wait(()=>cli.exitCode===0 && !fs.existsSync(directory),"CLI shutdown");
  await wait(()=>renderer.isDestroyed(),"renderer shutdown");
}
setTimeout(()=>{console.error("HXC fixture deadline");app.exit(1)},90000).unref();
app.whenReady().then(run).then(()=>finish(0),error=>{console.error(error);finish(1)});
async function finish(code) {
  if (cli && cli.exitCode === null) cli.kill();
  for (const win of BrowserWindow.getAllWindows()) win.destroy();
  server?.close();
  await vite?.close();
  fs.rmSync(temp,{recursive:true,force:true});
  app.exit(code);
}
