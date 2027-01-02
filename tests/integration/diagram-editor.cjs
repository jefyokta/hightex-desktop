// Bounded, local-only React and TipTap fixture. Never open a real user profile.
const { app, BrowserWindow } = require("electron");
const { mkdirSync, mkdtempSync } = require("node:fs");
const path = require("node:path");
const folder = path.join(require("node:os").tmpdir(), "hightex-diagrams");
mkdirSync(folder, {recursive:true});
const temp = mkdtempSync(path.join(folder, "editor-"));
app.setPath("userData", temp);
const html = `<!doctype html><html><body><div id="app"></div><script type="module">
import React from "react";
import {createRoot} from "react-dom/client";
import {Editor} from "@tiptap/core";
import {EditorContent} from "@tiptap/react";
import {ChapterExtensions} from "/src/editor/chapter/chapter-extensions.ts";
import {Document} from "/src/editor/document/index.ts";
import {Storage} from "/src/editor/storage/index.ts";
import {events} from "/src/editor/event/index.ts";
import {DiagramEditor} from "/src/editor/diagram/dialog.tsx";
import {requestDiagram} from "/src/editor/diagram/request.ts";
import {TooltipProvider} from "/src/components/ui/tooltip.tsx";
import {ensureUniqueId} from "/src/editor/extensions/uuid/normalize-editor.ts";
import {setCurrentLanguage} from "/src/utils/lang.ts";
window.config={get:()=>({language:'en',editor:{}})};
setCurrentLanguage("en");
const assert = (ok,msg)=>{if(!ok)throw Error(msg)};
async function until(check,label) {
  for(let i=0;i<200;i++){
    if(check())return;
    await new Promise(r=>setTimeout(r,50));
  }
  throw Error(label+" "+document.body.innerText.slice(-300));
}
const editor=new Editor({element:document.createElement("div"), extensions: ChapterExtensions.contentSchema("attachment")});
const chapter = {document:{id:"demo",storage:Storage.instance,identities:{reserved:()=>new Set(),remember:()=>{}}}, getId:()=>"demo.attachment",getVersion:()=>null,
  query:{isNormalChapter:()=>false},sourceContent:()=>[{type:"paragraph",content:[{type:"text",text:"/diagram"}]}]};
Document.instance=chapter.document;
await events.create({editor,chapter});
const h=React.createElement;
createRoot(document.querySelector("#app")).render(h(TooltipProvider,null,h(EditorContent,{editor}),h(DiagramEditor,{editor})));
const dialog=()=>document.querySelector("dialog");
const save=()=>dialog()?.querySelector("footer button:last-child");
const ready=()=>save()&&!save().disabled;
const textarea=()=>dialog().querySelector("textarea");
const change=value=>{
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(textarea(),value);
  textarea().dispatchEvent(new Event("input",{bubbles:true}));
};
function image(){
  let result;
  editor.state.doc.descendants((n,pos)=>{if(n.type.name==="image")result={pos,...n.attrs};});
  return result;
}
window.check=async()=>{
  await until(()=>document.querySelector(".ProseMirror"),"mount");
  await new Promise(r=>setTimeout(r,100));
  const range={from:1,to:9};
  const initial=editor.state.doc;
  await requestDiagram(editor,{range});
  await until(ready,"first preview");
  const source=textarea().value;
  const {templates}=await import('/src/editor/diagram/source.ts');
  const click=async selector=>{
    await until(()=>dialog()?.querySelector(selector),selector);
    dialog().querySelector(selector).click();
    await new Promise(requestAnimationFrame);
  };
  await click("[data-browse-templates]");
  const choices=()=>dialog().querySelectorAll("[data-template]");
  assert(choices().length===4,"expected built-in templates");
  for (const [index,code] of Object.values(templates).entries()) {
    choices()[index].click();
    await new Promise(requestAnimationFrame);
    await until(ready,"render built-in "+index);
    save().click();
    await until(()=>textarea()?.value===code,"applied template source "+index);
    await click("[data-browse-templates]");
  }
  await click("footer button");
  assert(textarea().value===templates.class,"preview replaced draft on cancel");
  change(source);
  await new Promise(requestAnimationFrame);
  await until(ready,"restore draft");
  await click("[data-save-template]");
  const name=dialog().querySelector("form input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(name,"Contoh");
  name.dispatchEvent(new Event("input",{bubbles:true}));
  await new Promise(requestAnimationFrame);
  await click('form [type=submit]');
  change(templates.sequence);
  await new Promise(requestAnimationFrame);
  await until(ready,"different draft");
  await click("[data-browse-templates]");
  await click("[data-template=Contoh]");
  await until(ready,"custom preview");
  save().click();
  await until(()=>textarea()?.value===source,"applied custom template");
  assert(editor.state.doc===initial,"template browser modified document");
  const {workspaceTemplates}=await import('/src/editor/diagram/templates.ts');
  assert(workspaceTemplates.list().some(t=>t.name==="Contoh"&&t.code===source),"template missing");
  const upload=dialog().querySelector('input[type=file]');
  const files=new DataTransfer();
  files.items.add(new File([templates.sequence],"test.mmd",{type:"text/plain"}));
  upload.files=files.files;
  upload.dispatchEvent(new Event("change",{bubbles:true}));
  await until(()=>textarea().value===templates.sequence && ready(),"import mmd");
  let download;
  const originalDownload=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){download=fetch(this.href).then(r=>r.text())};
  try {dialog().querySelector("header button:last-child").click()} finally {HTMLAnchorElement.prototype.click=originalDownload}
  assert(await download===templates.sequence,"downloaded source changed");
  assert(workspaceTemplates.list()[0].code===source,"editing draft changed saved template");


  change("flowchart TD\\nA[");
  await until(()=>dialog().innerText.includes("line 2"),"syntax diagnostic");
  assert(save().disabled && dialog().querySelector("img"),"last preview");
  dialog().querySelector("footer button").click();
  await until(()=>!dialog(),"cancel");
  assert(editor.state.doc===initial,"changed on cancel");
  editor.commands.setTextSelection(range.to);
  await until(()=>document.body.innerText.includes("Insert diagram"),"slash suggestion");
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await until(ready,"insert");
  save().click();
  await until(()=>image()&&!dialog(),"insert transaction");
  ensureUniqueId(editor);
  const first=image();
  const attrs=editor.state.doc.toJSON();
  assert(!editor.state.doc.textContent.includes("/diagram"),"slash command survived");
  assert((await Storage.instance.assets.source(first.src)).content===source,"source not persisted");
  await until(()=>document.querySelector('[data-image-status="ready"] img'),"load stored visual");
  document.querySelector('[data-image-status="ready"] img').dispatchEvent(new MouseEvent("dblclick",{bubbles:true}));
  await until(ready,"double click");
  change(source+"\\n%% changed");
  await until(()=>save().disabled,"stale preview");
  await until(ready,"new preview");
  save().click();
  await until(()=>image().src!==first.src,"edit");
  const edited=image();
  assert(edited.width===first.width && edited.id===first.id,"lost attributes");
  editor.commands.undo();
  assert(JSON.stringify(editor.state.doc.toJSON())===JSON.stringify(attrs),"undo edit");
  editor.commands.redo();
  assert(image().src===edited.src,"redo edit");
  await requestDiagram(editor,{pos:image().pos,action:"detach"});
  assert(!(await Storage.instance.assets.source(image().src)),"detach");
  editor.commands.undo();
  assert(image().src===edited.src && !!(await Storage.instance.assets.source(edited.src)),"undo detach");
  const beforeSwitch=editor.state.doc;
  let pending;
  const capture=event=>{pending=event.detail};
  editor.view.dom.addEventListener("hightex-edit-diagram",capture,{once:true});
  await requestDiagram(editor,{pos:image().pos});
  const visual=await Storage.instance.assets.image(edited.src);
  const saving=pending.save(visual,source+" changed during save");
  Document.instance={id:"different"};
  assert(!await saving && editor.state.doc===beforeSwitch,"late save after switch");
  Document.instance=chapter.document;
  await until(()=>dialog(),"late dialog");
  dialog().querySelector("footer button").click();
  await until(()=>!dialog(),"close after switch");
  const originalSave=Storage.instance.assets.saveDiagram;
  Storage.instance.assets.saveDiagram=async()=>{throw Error("fixture failure")};
  const failure=await pending.save(visual,source).then(()=>false,()=>true);
  Storage.instance.assets.saveDiagram=originalSave;
  assert(failure && editor.state.doc===beforeSwitch,"failed save changed document");
  const other=new Editor({element:document.createElement("div"),extensions:ChapterExtensions.contentSchema("attachment")});
  await events.create({editor:other,chapter:{...chapter,document:{...chapter.document,id:"other"},
    getId:()=>"other.attachment",sourceContent:()=>[{type:"paragraph"}]}});
  const transfer=new DataTransfer();
  transfer.setData("text/html",editor.getHTML());
  other.view.pasteHTML(editor.getHTML(),new ClipboardEvent("paste",{clipboardData:transfer}));
  let copied;
  await until(()=>{
    other.state.doc.descendants(node=>{if(node.type.name==="image")copied=node.attrs.src});
    return copied;
  },"internal paste");
  assert(copied!==edited.src && (await Storage.instance.assets.source(copied)).content===source+"\\n%% changed","copy ownership");
  other.destroy();
  editor.setEditable(false);
  await requestDiagram(editor,{pos:image().pos});
  assert(!dialog(),"read-only dialog");
  return "slash insertion, syntax, cancel, edit, undo, redo, detach, late and failed save, internal paste, read-only OK";
};
</script></body></html>`;

let vite;
async function run() {
  const { createServer } = await import("vite");
  vite = await createServer({
    configFile:false, cacheDir:path.join(temp,"vite"), logLevel:"error",
    resolve:{alias:{"@":path.resolve("src")}},
    plugins:[(await import("@vitejs/plugin-react")).default(),{
      name:"diagram-fixture",configureServer(server){
        server.middlewares.use(async(req,res,next)=>{
          if(req.url!=="/")return next();
          res.setHeader("Content-Type","text/html");
          res.end(await server.transformIndexHtml("/",html));
        });
      }
    }],
    server:{host:"127.0.0.1",port:0,hmr:false},
  });
  await vite.listen();
  const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});
  win.webContents.on("console-message", e=>{if(e.level==="error")console.error(e.message)});
  await win.loadURL(vite.resolvedUrls.local[0]);
  for (let i = 0; i < 200; i++) {
    if (await win.webContents.executeJavaScript("!!window.check")) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  console.log(await win.webContents.executeJavaScript("window.check()"));
  const reopened=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false}});
  await reopened.loadURL(vite.resolvedUrls.local[0]);
  const saved = await reopened.webContents.executeJavaScript(`import("/src/editor/diagram/templates.ts").then(m=>m.workspaceTemplates.list().map(t=>t.name))`);
  if (saved.length!==1 || saved[0]!=="Contoh") throw Error("Template lost on reopening workspace");
  const isolated=new BrowserWindow({show:false,webPreferences:{partition:"temporary-workspace",backgroundThrottling:false}});
  await isolated.loadURL(vite.resolvedUrls.local[0]);
  const count = await isolated.webContents.executeJavaScript(`import("/src/editor/diagram/templates.ts").then(m=>m.workspaceTemplates.list().length)`);
  if (count!==0) throw Error("Template leaked into another storage partition");
  console.log("PASS Mermaid preview, mmd roundtrip, local persistence and isolation");
}
setTimeout(()=>app.exit(2),55000).unref();
async function finish(code) {
  for (const window of BrowserWindow.getAllWindows()) window.destroy();
  await vite?.close();
  app.exit(code);
}
app.whenReady().then(run).then(()=>finish(0),e=>{console.error(e);return finish(1)});
