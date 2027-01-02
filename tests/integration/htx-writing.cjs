// Hidden editor with real HTTP, MCP client, IPC, preload, native nodes and storage.
const { app, BrowserWindow, ipcMain } = require("electron");
const { auth, Client, StreamableHTTPClientTransport } = require("@modelcontextprotocol/client");
const { createServer } = require("node:http");
const { mkdtempSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { registerWritingHost, transpile } = require("./fixture-writing.cjs");
const mcpUI = process.argv.includes("--mcp-ui");
const protectionOnly = mcpUI || process.argv.includes("--protected-editing");

const dir = mkdtempSync(path.join(os.tmpdir(), "hightex-htx-writing-"));
process.on("uncaughtException", error => { console.error(error); app.exit(1); });
app.setPath("userData", dir);
app.disableHardwareAcceleration();
const limit = setTimeout(() => { console.error("HTX fixture timed out"); app.exit(1); }, 90000);

const preload = path.join(dir, "writing.cjs");
writeFileSync(preload, `(function(exports) { ${protectionOnly ? "" : transpile("electron/preload/writing")} })({});
  const { contextBridge, ipcRenderer } = require("electron");
  contextBridge.exposeInMainWorld("fixture", {
    protectionOnly: ${protectionOnly},
    mcpUI: ${mcpUI},
    press: (x,y) => ipcRenderer.invoke("fixture:press",x,y),
    call: call => ipcRenderer.invoke("fixture:call", call),
    signIn: () => ipcRenderer.invoke("fixture:sign-in"),
    agentConfig: () => ipcRenderer.invoke("fixture:agentConfig"),
    compact: enabled => ipcRenderer.invoke("fixture:compact",enabled),
    preview: view => ipcRenderer.invoke("fixture:preview",view),
    abortWait: () => ipcRenderer.invoke("fixture:abort-wait"),
    closed: () => ipcRenderer.invoke("fixture:closed"),
  });`);

function connect(win) {
  let client, endpoint, bearer;
  registerWritingHost(win, dir, async (name, auth) => {
    if (name === "writing:start") {
      endpoint = auth.url;
      if ("token" in auth) throw Error("Unexpected credential");
    }
    if (name === "writing:manual") {
      bearer = auth;
      client = new Client({ name: "native-fixture", version: "1" });
      await client.connect(new StreamableHTTPClientTransport(new URL(endpoint), {
        requestInit: { headers: { Authorization: "Bearer " + bearer } },
      }));
    }
  });
  ipcMain.handle("fixture:sign-in", async () => {
    let registration, discovery, verifier, browser, tokens;
    const redirectUrl = "http://127.0.0.1:33418/";
    const provider = {
      redirectUrl, state: () => "fixture-state",
      clientMetadata: { client_name: "Visual Studio Code", redirect_uris: [redirectUrl], token_endpoint_auth_method: "none" },
      clientInformation: () => registration, saveClientInformation: value => { registration = value; },
      discoveryState: () => discovery, saveDiscoveryState: value => { discovery = value; },
      codeVerifier: () => verifier, saveCodeVerifier: value => { verifier = value; },
      redirectToAuthorization: url => { browser = url; },
      tokens: () => tokens, saveTokens: value => { tokens = value; },
    };
    const options = { serverUrl: endpoint, scope: "mcp" };
    if (await auth(provider, options) !== "REDIRECT") throw Error("Expected sign-in");
    const redirect = await fetch(browser, { redirect: "manual" });
    const callback = new URL(redirect.headers.get("location"));
    if (callback.searchParams.get("state") !== "fixture-state" || !callback.searchParams.has("code"))
      throw Error("Unexpected callback");
    if (await auth(provider, { ...options, authorizationCode: callback.searchParams.get("code"),
      iss: callback.searchParams.get("iss") }) !== "AUTHORIZED") throw Error("Expected OAuth token");
    client = new Client({ name: "native-fixture", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(endpoint), { authProvider: provider }));
  });
  ipcMain.handle("fixture:agentConfig", () => ({
    executable: process.env.HIGHTEX_FIXTURE_NODE || require("node:child_process")
      .execFileSync(process.platform === "win32" ? "where.exe" : "/usr/bin/which", ["node"], {encoding:"utf8"}).trim().split(/\r?\n/)[0],
    argument: path.join(__dirname,"fixture-acp.mjs"),
  }));
  ipcMain.handle("fixture:call", async (_, call) => {
    const reply = await client.callTool({ name: call.name, arguments: call.args });
    const data = JSON.parse(reply.content[0].text);
    if (!reply.isError && (call.name === "read_image" && !call.args.metadataOnly || call.args.view === "preview")) {
      const media = reply.content[1];
      if (!media || media.type !== "image" || !media.data) throw Error("Expected image content " + JSON.stringify(data));
      if (call.name === "inspect_layout") writeFileSync(path.join(dir,"projection.png"), Buffer.from(media.data, "base64"));
    }
    return reply.isError ? data : { result: data };
  });
  let controller;
  ipcMain.handle("fixture:abort-wait", async () => {
    if (controller) {
      controller.abort();
      controller = undefined;
      return;
    }
    controller = new AbortController();
    void fetch(endpoint, {
      method: "POST", signal: controller.signal, headers: {
        Authorization: "Bearer " + bearer, Accept: "application/json, text/event-stream",
        "Content-Type": "application/json", "Mcp-Protocol-Version": "2025-11-25",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "wait_for_message", arguments: { agent: "Leaving" } } }),
    }).then(response => response.text()).catch(() => undefined);
  });
  ipcMain.handle("fixture:closed", async () => {
    await client.close();
    return fetch(endpoint).then(() => false, () => true);
  });
}

const html = String.raw`<!doctype html><html><body>
<div id="toolbar" data-editor-shell></div>
<div id="main-scroll" style="height:680px;overflow:auto">
<div data-editor-canvas style="transform:scale(.85);transform-origin:top left">
<div id="page" class="page ch" style="--start-counter:0"><div id="editor"></div></div>
</div></div>
<script type="module">
import React from "react";
import { Toaster } from "/src/components/ui/sonner.tsx";
import { createRoot } from "react-dom/client";
import { EditorContent } from "@tiptap/react";
import { useChapterEditor } from "/src/editor/chapter/use-chapter-editor.ts";
import { MemoryRouter, createMemoryRouter, RouterProvider } from "react-router-dom";
import { TooltipProvider } from "/src/components/ui/tooltip.tsx";
import "/src/App.css";
import "/src/css/workspace.css";
let BubbleMenu;
import { EditorPagination, paginationKey } from "/src/editor/pagination/index.ts";
import "/src/css/editor.css";
import "katex/dist/katex.min.css";
window.hightex={categories:async()=>[{id:"test",chapters:[{chapter:"1",title:"Chapter 1"},{chapter:"2",title:"Chapter 2"}]}]};
import { Chapter } from "/src/editor/chapter/chapter.ts";
import { Document } from "/src/editor/document/index.ts";
import { HighTexDB } from "/src/editor/storage/hightex-db.ts";
import { Storage } from "/src/editor/storage/index.ts";
import { events, getEditorChapterBuffer } from "/src/editor/event/index.ts";
import { prepareEditorExport } from "/src/document-export/source/prepare-editor.ts";
import { captureDocumentArchive } from "/src/editor/files.ts";
import { MathEditor } from "/src/editor/extensions/math/math-editor.tsx";
import { pastedFormula } from "/src/editor/extensions/math/clipboard.ts";
import { editFormula } from "/src/editor/extensions/math/request.ts";
import { evaluateSelection } from "/src/editor/htx.ts";
import { WritingSession } from "/src/mcp/session.ts";
import { McpSettingsSection } from "/src/components/settings/mcp-settings.tsx";
import { useWriting } from "/src/mcp/writing-control.tsx";
import { useProtectedEditing } from "/src/components/editor/protected-editing.tsx";
import { FormattingStrip } from "/src/components/editor/formatting-strip.tsx";
import { PDFRequestStatus } from "/src/components/editor/pdf-request-status.tsx";
import { ErrorProvider } from "/src/context/error-context.tsx";
import { ErrorSlave } from "/src/slaves/error.tsx";
import { ShouldNotified } from "/src/exception/interfaces/should-notified.ts";
import { setCurrentLanguage } from "/src/utils/lang.ts";
window.config={get:()=>({language:"en",editor:{}})};
window.profile={get:()=>({name:"Tester",nim:"1"}),picture:()=>null};
window.editor={flush:async key=>Storage.instance.waitForDocument(key),has:async()=>false};
setCurrentLanguage("en");
const check=(ok,label)=>{if(!ok)throw Error(label+" | "+document.body.innerText.slice(0,700))};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const until=async(predicate,label)=>{
  for(let i=0;i<150;i++){if(predicate())return;await wait(20)}
  check(false,label);
};
const button=label=>Array.from(document.querySelectorAll("button")).find(el=>el.textContent.trim()===label || el.getAttribute("aria-label")===label);
async function click(label){
  await until(()=>button(label)&&!button(label).disabled,"Button "+label);
  button(label).click();
  await wait(45);
}
async function call(name,args={}){
  const reply=await fixture.call({name,args});
  check(!reply.error && !reply.result.error,name+" "+JSON.stringify(reply));
  return reply.result;
}
const id="fixture", db=HighTexDB.getInstance();
const owner=new Document(id);
Document.instance=owner;
owner.doc={id,title:"Writing",altTitle:"Example",category:"test",config:{},keywords:[]};
owner.ready=true;
owner.chapters=["1","2"].map(chapter=>new Chapter({chapter,documentId:id,document:owner,isolated:true}).setTitle("Chapter "+chapter));
let editor, current;
const root=createRoot(document.getElementById("toolbar"));
const content=createRoot(document.getElementById("editor"));
const toolbarState=React.createContext(null);
function Toolbar(){
  React.useContext(toolbarState);
  const writing=useWriting(id,editor,open);
  const blockEdit=useProtectedEditing(editor,writing?.review);
  return React.createElement(React.Fragment,null,writing?.controls,editor && React.createElement(MathEditor,{editor}),React.createElement(Toaster,{position:"bottom-right"}),
    fixture.protectionOnly && React.createElement(ErrorProvider,null,React.createElement(ErrorSlave),
      React.createElement(FormattingStrip,{blockEdit},React.createElement("button",{onClick:()=>editor.commands.toggleBold()},"Bold"))));
}
const router=createMemoryRouter([{path:"*",element:React.createElement(Toolbar)}],{initialEntries:["/document/fixture/1"]});
function renderToolbar(){
  root.render(React.createElement(toolbarState.Provider,{value:{editor}},React.createElement(RouterProvider,{router})));
}
const saved=()=>Storage.instance.waitForDocument(id);
import { usePDFEditingLock } from "/src/hooks/use-editor.tsx";
function ChapterView({chapter,pdf}) {
  const extensions=React.useMemo(()=>[...chapter.extensions.get(),EditorPagination.configure({documentNumbering:false})],[chapter]);
  const instance=useChapterEditor(chapter,{extensions,onUpdate:({editor})=>events.update({editor})});
  usePDFEditingLock(instance,pdf);
  React.useLayoutEffect(()=>{editor=instance},[instance]);
  return React.createElement(React.Fragment,null,React.createElement(EditorContent,{editor:instance}),
    fixture.mcpUI && instance && React.createElement(BubbleMenu,{editor:instance}),
    fixture.protectionOnly && pdf && React.createElement(PDFRequestStatus,{editor:instance,
      request:{busy:true,phase:"capture",elapsedMs:0,diagnostics:[],cancel:()=>{}}}));
}
function renderChapter(pdf=false) {
  content.render(React.createElement(MemoryRouter,null,React.createElement(TooltipProvider,null,
    React.createElement(ChapterView,{key:current.getId(),chapter:current,pdf}))));
}
async function open(key) {
  await saved();
  if(editor){events.destroy({editor});editor.destroy()}
  current=owner.chapters.find(c=>c.getChapter()===key);
  Chapter.setInstance(current);
  editor=null;
  renderChapter();
  await until(()=>editor && editor.view.dom.isConnected,"EditorContent mounted");
  await events.create({editor,chapter:current});
  editor.commands.setEditorPagination(true);
  renderToolbar();
}
const text=()=>JSON.stringify(editor.getJSON());
const fill=(el,value)=>{
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,value);
  el.dispatchEvent(new Event("input",{bubbles:true}));
};
async function checkMcpUI(chat){
  const initial=text(), originalURL=location.href;
  const ask=async(bubble=false)=>{
    const from=editor.state.doc.firstChild.nodeSize+1;
    editor.commands.setTextSelection({from,to:from+42});
    editor.view.focus();
    if(bubble){
      await until(()=>document.querySelector(".selection-ask")?.getBoundingClientRect().width,"MCP in selection toolbar");
      await wait(320);
      await fixture.preview("selection-toolbar");
      document.querySelector(".selection-ask").click();
    }else editor.view.dom.dispatchEvent(new KeyboardEvent("keydown",{key:"i",metaKey:true,bubbles:true,cancelable:true}));
    await until(()=>document.querySelector(".agent-ask"),"Open selection");
    await wait(100);
    return document.querySelector(".agent-ask");
  };
  setCurrentLanguage("id");
  renderToolbar();
  const form=await ask(true);
  check(form.textContent.includes("Research methods") && document.activeElement===form.querySelector("input"),"Focused preview of selected text");
  check(CSS.highlights.has("hightex-selection"),"Selection stays visible while typing");
  check(!document.querySelector(".selection-bubble"),"Only one selection toolbar at a time");
  await fixture.preview("mcp-selection");
  form.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}));
  await until(()=>!CSS.highlights.has("hightex-selection") && editor.view.hasFocus(),"Return to selection");
  setCurrentLanguage("en");
  renderToolbar();
  const prompt=(await ask()).querySelector("input");
  fill(prompt,"Explain this passage");
  await click("Add to chat");
  const composer=()=>document.querySelector(".agent-chat textarea");
  await until(()=>composer()?.value==="Explain this passage" && button("Remove attachment"),"Stage prompt and passage");
  check(!chat.sent && document.querySelector(".agent-composer").textContent.includes("Research methods"),"No implicit send");
  await fixture.preview("chat-attachment");
  const expand=document.querySelector(".agent-composer button[aria-expanded]");
  expand.click();
  await until(()=>document.querySelector(".agent-composer pre"),"Expand attachment");
  await click("Remove attachment");
  await click("Add context");
  await until(()=>document.querySelector('[role="option"]'),"Context choices");
  await fixture.preview("chat-context");
  const picker=document.querySelector(".agent-composer input");
  fill(picker,"Chapter 2");
  await until(()=>document.querySelector('[role="option"]')?.textContent.includes("Chapter 2"),"Find chapter");
  picker.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await click("Remove Chapter 2");
  fill(composer(),"");
  await ask();
  await click("Summarize");
  await until(()=>chat.sent?.includes("read_attachment") && chat.sent.includes("Summarize"),"Send quick action");
  const opened=[];
  window.file={openExternal:async url=>{opened.push(url)}};
  chat.receive("test",{state:chat.state,message:{role:"agent",agent:"Test agent",
    text:"**Research methods**\n\nThe passage describes interviews and a survey. See [methodology](https://example.org/method) and [notes](http://example.org)."}});
  await until(()=>document.querySelector(".chat-source"),"Source rendered");
  check(document.querySelectorAll(".chat-source").length===1 && !document.querySelector(".agent-chat a"),"HTTPS only, no anchors");
  document.querySelector(".chat-source").click();
  check(opened.join()==="https://example.org/method" && location.href===originalURL,"Use external handler without navigating");
  await fixture.preview("chat-reply");
  await click("Document health");
  await until(()=>button("Check again") && document.querySelector(".agent-finding"),"Local health results");
  check(document.querySelectorAll("[data-health-group]").length===5 && !document.querySelector(".agent-chat a,.agent-chat summary"),"Button-based health groups");
  const repeated=document.querySelector('[data-health-group="repeated"] button');
  if(repeated.getAttribute("aria-expanded")!=="true")repeated.click();
  await wait(170);
  const row=document.querySelector('[data-health-group="repeated"] .agent-finding');
  row.click();
  await until(()=>row.getAttribute("aria-current")==="true","Visit a finding");
  await fixture.preview("chat-health");
  await click("Check again");
  await until(()=>!row.isConnected && button("Check again"),"Fresh scan resets active result");
  setCurrentLanguage("id");
  renderToolbar();
  await until(()=>button("Periksa lagi"),"Indonesian findings");
  await fixture.preview("chat-pemeriksaan");
  document.documentElement.classList.add("dark");
  await fixture.compact(true);
  await until(()=>innerWidth===360,"Compact window");
  await wait(150);
  await fixture.preview("compact-health");
  const compactFinding=document.querySelector('[data-health-group="repeated"] .agent-finding');
  compactFinding.click();
  await until(()=>button("Kembali ke hasil pemeriksaan")?.getBoundingClientRect().top>innerHeight/2,"Reveal document under compact panel");
  await fixture.preview("compact-location");
  await click("Kembali ke hasil pemeriksaan");
  check(document.activeElement===compactFinding,"Return focus to finding");
  await click("Kembali ke chat");
  await wait(100);
  const panel=document.querySelector(".agent-chat");
  check(panel.scrollWidth<=panel.clientWidth && button("Kirim").getBoundingClientRect().bottom<=innerHeight,"Compact controls fit");
  await fixture.preview("compact-chat");
  setCurrentLanguage("en");
  renderToolbar();
  await until(()=>button("Send"),"English chat");
  window.file.openExternal=async()=>{throw Error("Fixture denied opening the browser")};
  document.querySelector(".chat-source").click();
  await until(()=>document.body.textContent.includes("The source could not be opened"),"Failed source handled locally");
  check(text()===initial && location.href===originalURL,"No content or window change");
  await fixture.compact(false);
  window.writing.state=async()=>({settings:{mode:"readOnly"}});
  chat.status(undefined);
  await until(()=>!document.querySelector(".agent-chat") && innerWidth>800,"Session closed");
  await click("MCP");
  const trigger=document.querySelector('[role="combobox"][aria-label="Choose an agent"]');
  trigger.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await until(()=>document.querySelectorAll('[role="option"]').length===10,"Agent choices");
  await wait(200);
  await fixture.preview("agent-choices");
  const codex=Array.from(document.querySelectorAll('[role="option"]')).find(el=>el.textContent.trim()==="Codex CLI");
  codex.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await until(()=>trigger.textContent.includes("Codex CLI") && !document.querySelector('[role="listbox"]'),"Select terminal agent");
  await click("Access");
  check(document.querySelector('input[value="readOnly"]').checked,"Read-only default preserved");
  document.querySelector('input[value="interactive"]').click();
  await wait(150);
  await fixture.preview("enable");
  return "MCP UI passed";
}
async function protectedEditing(){
  // Simulate a workspace handoff without opening an agent connection.
  let send;
  const chat={state:{status:"waiting",agent:"Test agent",ticket:"example"}};
  window.writing={
    state:async()=>({settings:{mode:"workspace"},active:{documentId:id,session:"test",mode:"workspace",connected:true,
      transfer:{request:"test",target:id,mode:"workspace"}}}),
    ready:async()=>{},stop:async()=>{},memory:async()=>"",onStatus:()=>()=>{},
    listen:listener=>{send=listener;return ()=>{send=undefined}},
  };
  if(fixture.mcpUI){
    await import("/src/css/editor-chrome.css");
    ({BubbleMenu}=await import("/src/components/editor/bubble-menu.tsx"));
    const value="Research methods combine interviews and a survey to compare the two groups.";
    await db.chapters.put({id:id+".1",content:[1,2].map(index=>({type:"paragraph",attrs:{id:"example-"+index},content:[{type:"text",text:value}]}))});
    Object.assign(window.writing,{
      onStatus:listener=>{chat.status=listener;return ()=>{chat.status=undefined}},
      onChat:listener=>{chat.receive=listener;return ()=>{chat.receive=undefined}},
      chatState:async()=>chat.state,
      sendChat:async(key,ticket,text)=>{
        chat.sent=text;
        chat.receive(key,{state:{...chat.state,status:"replying",ticket},message:{role:"you",text}});
        return true;
      },
    });
  }
  await db.documents.put({...owner.doc,id:"parent"});
  Object.assign(owner.doc,{parentId:"parent",parentRevision:"base",branchName:"Working copy"});
  await db.documents.put(owner.doc);
  await open("1");
  await until(()=>send,"Workspace attached");
  if(fixture.mcpUI)return checkMcpUI(chat);
  const tool=async(name,args={})=>{
    const reply=await send("test",{name,args});
    check(!reply.error,name+" "+reply.error);
    return reply.result;
  };
  const key=(node,key,mods={})=>node.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true,...mods}));
  const press=async node=>{
    const rect=node.getBoundingClientRect();
    await fixture.press(Math.round(rect.left+rect.width/2),Math.round(rect.top+Math.min(12,rect.height/2)));
  };
  const host=editor.view.dom.parentElement;
  const start=text(), selection=editor.state.selection;
  const notices=[];
  window.addEventListener("error",event=>{
    if(event.error instanceof ShouldNotified) notices.push(event.error);
  });
  setCurrentLanguage("id");
  editor.view.focus();
  const {revision}=await tool("read_chapter",{chapter:"1"});
  const begin=draftId=>tool("begin_draft",{chapter:"1",draftId,action:"insert",revision});
  await begin("locked");
  await until(()=>document.querySelector(".mcp-draft") && editor.view.dom.inert,"Protected preview");
  const warnings=()=>[...document.querySelectorAll('[data-sonner-toast][data-type=warning]:not([data-removed=true])')];
  const field=document.createElement("textarea");
  document.body.append(field);
  field.focus();
  check(key(field,"a") && key(host,"c",{metaKey:true}) && key(host,"ArrowRight"),"Other input, copy and navigation");
  await wait(100);
  check(!warnings().length,"No notice while reading");
  await press(host);
  await until(()=>button("Tinjau draf"),"Typing on protected paper shows action");
  check(!key(host,"Delete") && !key(host,"b",{metaKey:true}) && !key(host,"a",{repeat:true}),"Blocked editing shortcuts");
  check(!host.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true})),"Blocked paste");
  await wait(420);
  check(notices.length===1 && warnings().length===1 && text()===start && !editor.isEditable,"One warning and untouched text");
  check(warnings()[0].getBoundingClientRect().bottom < document.querySelector(".mcp-draft").getBoundingClientRect().top,
    "Draft controls remain visible");
  await fixture.preview("draft-lock");
  await click("Tinjau draf");
  check(document.activeElement.matches(".mcp-draft") && !editor.isEditable,"Review focuses panel without discarding");
  await until(()=>!button("Tinjau draf"),"Dismissed action");
  await click("Bold");
  await until(()=>button("Tinjau draf"),"Toolbar warns too");
  const stale=notices.at(-1).action.props.onClick;
  renderChapter(true);
  await until(()=>!editor.options.editable && document.querySelector("[data-document-compile-modal]"),"PDF lock");
  const modal=document.querySelector("[data-document-compile-modal]");
  check(!key(modal,"a"),"Editing blocked in PDF dialog");
  await until(()=>modal.querySelector("[role=alert]")?.textContent.includes("PDF"),"PDF warning inside modal");
  check(!modal.textContent.includes("Tinjau draf"),"No unlock during export");
  await tool("cancel_draft",{draftId:"locked",revision:0});
  await until(()=>!editor.view.dom.inert,"Review ended");
  check(!editor.isEditable && text()===start && selection.eq(editor.state.selection),"PDF still owns lock and selection intact");
  renderChapter();
  await until(()=>editor.isEditable && !document.querySelector("[data-document-compile-modal]"),"Unlocked after PDF");
  await begin("next");
  await until(()=>document.querySelector(".mcp-draft"),"Second review");
  stale();
  check(!document.activeElement.matches(".mcp-draft"),"Old action cannot focus another draft");
  // Hold the real workspace save at the chapter boundary while the user types.
  const accept=current.acceptReview.bind(current);
  let resume;
  current.acceptReview=async prepare=>{
    await new Promise(resolve=>{resume=resolve});
    await accept(prepare);
  };
  await tool("append_draft",{draftId:"next",revision:0,markdown:"Saved revision"});
  await tool("evaluate_draft",{draftId:"next",revision:1});
  await until(()=>resume && document.querySelector(".mcp-draft")?.textContent.includes("Menerapkan"),"Saving draft");
  await press(host);
  await until(()=>warnings().some(el=>el.textContent.includes("selesai disimpan")),"Saving notice");
  check(!notices.at(-1).action && !editor.isEditable,"No unlock while saving");
  resume();
  await until(()=>editor.isEditable && !document.querySelector(".mcp-draft"),"Saved workspace revision");
  const revised=text();
  check(revised.includes("Saved revision") && !JSON.stringify(await db.chapters.get("parent.1")??{}).includes("Saved revision"),"Working copy only");
  await tool("request_review");
  await click("Tinjau perubahan");
  await until(()=>document.querySelector('[data-comparison-scroll=branch]'),"Comparison ready");
  const pane=document.querySelector('[data-comparison-scroll=branch]');
  await press(pane);
  await until(()=>button("Kembali mengedit"),"Action inside comparison");
  await wait(300);
  await fixture.preview("comparison-lock");
  await click("Kembali mengedit");
  await until(()=>editor.view.hasFocus() && !document.querySelector("[role=dialog]"),"Return to editor");
  check(!(await tool("get_document")).canWrite && text()===revised,"AI stays paused and original input is discarded");
  editor.commands.insertContent("New");
  check(text()!==revised && editor.commands.undo() && text()===revised,"New input and undo work");
  return "Protected editing passed";
}
window.run=async()=>{
  const bib="@article{knuth2025,author={Knuth, Donald},title={Algorithms},journal={Example},year={2025}}";
  await db.documents.put(owner.doc);
  await db.cite.put({key:"knuth2025",bib});
  const count=await db.cite.count();
  for(const [key,value] of [["1","See @cite(knuth2025)."],["2","Other chapter"]]){
    await db.chapters.put({id:id+"."+key,content:[{type:"paragraph",attrs:{id:"para-"+key},content:[{type:"text",text:value}]}]});
  }
  owner.category=(await window.hightex.categories())[0];
  if(fixture.protectionOnly)return protectedEditing();
  await open("1");
  const initial=text();
  await until(()=>paginationKey.getState(editor.state)?.result && !paginationKey.getState(editor.state)?.pending,"Initial style capture before controls");
  editor.commands.insertContentAt(editor.state.doc.content.size,{type:"codeBlock",attrs:{language:"javascript"},content:[{type:"text",text:"let n = 0"}]});
  await until(()=>document.querySelector("#page pre")&&document.querySelector('[data-editor-node-controls] [role=combobox]'),"Code block selector");
  const lang=document.querySelector('[data-editor-node-controls] [role=combobox]');
  for(const zoom of [.75,1,1.5]){
    document.querySelector("[data-editor-canvas]").style.transform="scale("+zoom+")";
    await wait(60);
    const r=lang.getBoundingClientRect();
    const value=lang.querySelector("[data-slot=select-value]");
    check(value.scrollHeight<=value.clientHeight+1 && value.scrollWidth<=value.clientWidth+1 && r.height>0 && r.top>=0 && r.right<innerWidth,"Visible code selector "+zoom+" "+[value.scrollHeight,value.clientHeight,value.scrollWidth,value.clientWidth,r.height]);
  }
  document.querySelector("[data-editor-canvas]").style.transform="scale(.85)";
  lang.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await until(()=>document.querySelector('[role=option]'),"Language options");
  const option=[...document.querySelectorAll('[role=option]')].find(el=>el.textContent.trim()==="python");
  option.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await until(()=>lang.textContent.includes("python"),"Select language");
  editor.commands.undo();
  if(text()!==initial) editor.commands.undo();
  check(text()===initial,"Restore code fixture");

  const from=editor.state.doc.firstChild.nodeSize+5;
  editor.commands.setTextSelection(from);
  editFormula(editor,{mode:"block",latex:""});
  await until(()=>document.querySelector("math-field"),"Visual math");
  await until(()=>document.querySelector("math-field")?.shadowRoot,"MathLive mounted");
  await click("π");
  await fixture.preview("math");
  await until(()=>document.querySelector(".formula-preview .katex")?.textContent.includes("π"),"Live KaTeX");
  await click("LaTeX");
  const latex=document.querySelector(".formula-dialog textarea");
  check(latex.value.includes("pi"),"Visual LaTeX");
  fill(latex,"\\notAFormula{");
  await until(()=>button("Apply")?.disabled,"Invalid formula disabled");
  fill(latex,"E=mc^2");
  await click("Apply");
  await until(()=>document.querySelector("#page [data-latex]"),"New equation");
  const eq=document.querySelector("#page [data-latex]");
  check(eq.id && eq.dataset.latex==="E=mc^2","Equation ID and source");
  eq.querySelector("[role=button]").click();
  await click("LaTeX");
  fill(document.querySelector(".formula-dialog textarea"),"x=2");
  await click("Cancel");
  check(eq.dataset.latex==="E=mc^2","Cancel keeps source");
  const equationId=eq.id;
  eq.querySelector("[role=button]").click();
  await click("LaTeX");
  fill(document.querySelector(".formula-dialog textarea"),"x=2");
  await click("Apply");
  await until(()=>document.getElementById(equationId)?.dataset.latex==="x=2","Edit preserves equation target");
  editor.commands.undo();
  await until(()=>document.getElementById(equationId)?.dataset.latex==="E=mc^2","Undo formula edit");
  editor.commands.undo();
  check(text()===initial,"Equation undo");
  const paste=(mime,value)=>{
    const data=new DataTransfer();
    data.setData(mime,value);
    return data;
  };
  check(pastedFormula(paste("text/latex","x^2"))?.latex==="x^2","LaTeX clipboard");
  check(!pastedFormula(paste("text/plain","mixed $x$ text")),"Keep mixed text");
  check(!pastedFormula(paste("text/html","<p>before</p><math><mi>x</mi></math>")),"Keep mixed HTML");
  check(pastedFormula(paste("text/html",'<span class="katex"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">x^2</annotation></semantics></math><span>x2</span></span>')).latex==="x^2","TeX annotation");
  check(pastedFormula(paste("text/plain","$$x^2$$")).mode==="block","Block delimiter");
  const data=paste("text/html","<math><mfrac><mi>a</mi><mi>b</mi></mfrac></math>");
  editor.commands.setTextSelection(from);
  editor.view.dom.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
  await click("LaTeX");
  check(document.querySelector(".formula-dialog textarea").value.includes("frac"),"MathML fraction");
  await click("Apply");
  await until(()=>document.querySelector("#page [data-math-inline]"),"Inline formula");
  document.querySelector("#page [data-math-inline]").click();
  await click("LaTeX");
  fill(document.querySelector(".formula-dialog textarea"),"x^2");
  await click("Apply");
  check(text().includes("x^2"),"Edit inline formula");
  editor.commands.undo();
  editor.commands.undo();
  check(text()===initial,"Inline undo");

  editor.commands.setTextSelection({from,to:from+"@cite(knuth2025)".length});
  await evaluateSelection(editor);
  check(text().includes('"type":"cite"'),"Native citation "+text());
  editor.commands.undo();
  check(text()===initial,"Manual Undo");
  // Interleave a structurally identical ProseMirror replacement with the
  // async revision check, before the external MCP client starts.
  const local=new WritingSession(id,()=>editor,open,()=>{});
  const baseline=await local.handle({name:"read_chapter",args:{chapter:"1"}});
  const race=local.handle({name:"begin_draft",args:{
    chapter:"1",draftId:"same-content",action:"insert",revision:baseline.result.revision,
  }});
  await Promise.resolve();
  const old=editor.state.doc;
  const pos=old.firstChild.nodeSize;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos,undefined,old.child(1).attrs).setMeta("addToHistory",false));
  check(editor.state.doc!==old && editor.state.doc.eq(old),"Rebuilt document keeps identical content");
  const equal=await race;
  check(equal.result?.status==="writing","Identical document during begin_draft "+JSON.stringify(equal));
  local.discard();
  editor.commands.setTextSelection({from,to:from+5});
  await local.attachments.capture();
  const selectedSource=(await local.attachments.choices()).find(link=>link.args.chapter==="1");
  local.attachments.toggle(selectedSource);
  const changedRace=local.handle({name:"begin_draft",args:{
    chapter:"1",draftId:"real-change",action:"insert",revision:baseline.result.revision,
  }});
  await Promise.resolve();
  editor.view.dispatch(editor.state.tr.insertText("Transient ",pos+1));
  check((await changedRace).error?.includes("read_chapter") && editor.isEditable,"Concurrent real edit blocks begin_draft");
  let refused=false;
  try { await local.attachments.prepare("stale"); } catch { refused=true; }
  check(refused && local.attachments.current,"Stale passage stays in the composer");
  local.attachments.remove();
  refused=false;
  try { await local.attachments.prepare("stale context"); } catch { refused=true; }
  check(refused && local.attachments.links.length===1,"Stale source link cannot silently move");
  editor.commands.undo();
  await saved();
  check(text()===initial,"Original content after race");
  local.dispose();
  await click("MCP");
  const choose=async(label,value)=>{
    const trigger=document.querySelector('[role="combobox"][aria-label="'+label+'"]');
    trigger.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
    const option=()=>Array.from(document.querySelectorAll('[role="option"]')).find(el=>el.textContent.trim()===value);
    await until(option,"Option "+value);
    option().dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
    await until(()=>trigger.textContent.includes(value)&&!document.querySelector('[role="listbox"]'),"Selected "+value);
  };
  const password="isolated fixture password";
  const permissions=async()=>{if(!document.querySelector('input[value="readOnly"]')) await click("Access")};
  await choose("Choose an agent","VS Code · Copilot");
  await permissions();
  await until(()=>document.querySelector('input[value="readOnly"]')?.checked,"read-only default");
  document.querySelector('input[value="interactive"]').click();
  await wait(60);
  await click("Access");
  setCurrentLanguage("id");
  renderToolbar();
  await until(()=>button("Buat kata sandi MCP"),"Indonesian permission notice");
  await wait(180);
  await fixture.preview("enable");
  setCurrentLanguage("en");
  renderToolbar();
  await click("Create MCP password");
  await until(()=>document.querySelectorAll('input[type=password]').length===2,"setup");
  for(const input of document.querySelectorAll("input[type=password]")) fill(input,password);
  await wait(50);
  document.querySelector("input[type=password]").form.requestSubmit();
  await click("I saved the code");
  await until(()=>button("Stop MCP"),"Session listener ready");
  let copied;
  Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{copied=text}}});
  const popup=()=>document.querySelector(".mcp-popup");
  const checkPanel=()=>{
    const panel=popup();
    check(panel.scrollWidth<=panel.clientWidth && panel.getBoundingClientRect().bottom<=innerHeight+1,"MCP panel fits");
    check(!panel.querySelector("pre,summary"),"CLI outside editor");
  };
  const showIndonesian=async view=>{
    setCurrentLanguage("id");
    renderToolbar();
    await until(()=>button("Hentikan MCP"),"Indonesian panel");
    await wait(200);
    checkPanel();
    await fixture.preview(view);
    setCurrentLanguage("en");
    renderToolbar();
    await until(()=>button("Stop MCP"),"English panel");
  };
  const authorize=async()=>{
    if (!button("Copy token")) await click("Connection help");
    await click("Copy token");
    await until(()=>document.querySelector("input[type=password]"),"Verify owner");
    fill(document.querySelector("input[type=password]"),password);
    await wait(50);
    document.querySelector("input[type=password]").form.requestSubmit();
    await until(()=>button("Connection details"),"Manual session ready");
  };
  await showIndonesian("connect");
  document.documentElement.classList.add("dark");
  await fixture.compact(true);
  await until(()=>innerWidth===360 && innerHeight===425,"Compact editor window");
  await wait(200);
  checkPanel();
  await fixture.preview("compact");
  document.documentElement.classList.remove("dark");
  await fixture.compact(false);
  await until(()=>innerWidth>900,"Restore normal editor window");
  await wait(180);
  await click("Copy configuration");
  check(!JSON.parse(copied).mcpServers.hightex.headers, "Copilot uses OAuth");
  await until(()=>popup()?.textContent.includes("Sign in"),"Next action after copying");
  await click("MCP");
  await until(()=>!popup(),"Dismiss setup");
  await click("MCP");
  await until(()=>popup()?.textContent.includes("Sign in") && !button("Copy configuration"),"Keep setup step after closing");
  await click("Connection help");
  popup().querySelector('[aria-label="Copy URL"]').click();
  const endpoint=copied;
  await authorize();
  const token=copied;
  check(token.length===64 && !document.body.textContent.includes(token),"Token only copied on request");
  const snapshot=await writing.state();
  check(snapshot.history.length===1 && !JSON.stringify(snapshot).includes(token),"Access history excludes secrets");
  await click("MCP");
  const box=document.createElement("div");
  box.style.cssText="position:fixed;z-index:10;inset:0;overflow:auto;background:var(--background)";
  document.body.append(box);
  const prefs=createRoot(box);
  prefs.render(React.createElement(McpSettingsSection,{guideKey:"fixture"}));
  await until(()=>button("Copy JSON"),"Guide opens from the editor");
  const defaultMode=box.querySelector("fieldset label select");
  const initialMode=defaultMode.value;
  defaultMode.selectedIndex=(defaultMode.selectedIndex+1)%defaultMode.options.length;
  defaultMode.dispatchEvent(new Event("change",{bubbles:true}));
  await until(()=>button("Save settings"),"Save appears after changing MCP settings");
  await click("Cancel");
  await until(()=>!button("Save settings") && defaultMode.value===initialMode,"Cancel restores previous access");
  check((await writing.state()).active.session===snapshot.active.session,"Cancel leaves active session intact");
  const disclosure=button("Setup guide");
  check(disclosure.getAttribute("aria-expanded")==="true","Expanded setup guide");
  disclosure.click();
  await until(()=>!button("Copy JSON"),"Collapse setup guide");
  disclosure.click();
  await until(()=>button("Copy JSON"),"Reopen setup guide");
  const guide=()=>box;
  await fixture.preview("settings");
  const checkToast=label=>until(()=>{
    const node=Array.from(document.querySelectorAll("[data-sonner-toast]"))
      .find(el=>el.textContent.includes(label) && el.dataset.removed!=="true");
    if(!node) return false;
    const rect=node.getBoundingClientRect();
    return rect.left>innerWidth/2 && rect.top>innerHeight/2 && rect.bottom<=innerHeight && rect.right<=innerWidth;
  },"Toast in bottom-right corner: "+label);
  await choose("MCP client","Codex CLI");
  await click("Copy setup");
  check(copied==="codex mcp add hightex --url "+endpoint+" --bearer-token-env-var HIGHTEX_MCP_TOKEN","Codex endpoint");
  check(!guide().querySelector("pre"),"Commands start collapsed");
  await click("Register once");
  check(guide().querySelector("pre").textContent===copied,"Setup preview matches clipboard");
  await choose("MCP client","Claude Code");
  await click("Copy setup");
  check(copied.startsWith("claude mcp add") && copied.includes(endpoint) && !copied.includes(token),"Claude setup");
  await choose("Terminal shell","PowerShell");
  await click("Copy command");
  check(copied.includes("-AsSecureString") && copied.includes("claude") && !copied.includes(token),"PowerShell launch");
  await click("Start a session");
  check(guide().querySelector("pre").textContent===copied && !guide().textContent.includes(token),"Manual token entry only");

  await choose("MCP client","VS Code · Copilot");
  await click("Copy JSON");
  const copilot=JSON.parse(copied).mcpServers.hightex;
  check(copilot.url===endpoint && copilot.headers.Authorization==="Bearer $"+"{HIGHTEX_MCP_TOKEN}" &&
    !copied.includes(token) && guide().textContent.includes(".copilot/mcp-config.json"),"VS Code Copilot Global");
  const useToken = box.querySelector('input[type="checkbox"]');
  check(useToken.checked,"Guide matches the current manual session");
  useToken.click();
  await until(()=>!button("Copy command"),"OAuth setup omits token prompt");
  await click("Copy JSON");
  const oauth=JSON.parse(copied).mcpServers.hightex;
  check(oauth.url===endpoint && !oauth.headers && guide().textContent.includes("Sign in"),"Copilot OAuth setup");
  useToken.click();
  await click("Copy command");
  check(copied.includes("code .") && copied.includes("-AsSecureString") && !copied.includes(token),"VS Code token prompt");
  check(guide().scrollWidth<=guide().clientWidth,"Guide width");
  await choose("MCP client","VS Code · Local (legacy)");
  await click("Copy JSON");
  check(JSON.parse(copied).servers.hightex.url===endpoint && !copied.includes(token),"VS Code Local JSON");
  check(guide().scrollWidth<=guide().clientWidth,"Guide width");
  const tab=button("Agent prompts");
  tab.dispatchEvent(new MouseEvent("mousedown",{bubbles:true,button:0}));
  await until(()=>button("Copy prompt"),"Agent prompts tab");
  check(guide().scrollWidth<=guide().clientWidth,"Guide width");

  await click("Copy prompt");
  check(copied.includes("get_document") && !copied.includes(token),"Read-only prompt");
  await click("MCP chat");
  check(guide().querySelector("pre").textContent.includes("wait_for_message"),"Preview chat instructions");
  await click("Copy instructions");
  check(copied.includes("get_writing_guide") && copied.includes("evaluate_draft") && !copied.includes(token),"Writing prompt");
  prefs.unmount(); box.remove();
  check((await call("get_writing_guide")).guide.includes("read_selection"),"Agent guide");
  check((await call("get_document")).chapters.length===2,"Grant");
  history.pushState({}, "", "/document/fixture/1");
  check((await call("list_references")).length===0,"Unrelated workspace keys are private");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  const read=chapter=>call("read_chapter",{chapter});
  const first=await read("1");
  const range=await call("read_chapter",{chapter:"1",start:0,end:1,revision:first.revision});
  check(range.blocks.length===1 && range.revision===first.revision,"Scoped read");
  check((await call("get_outline")).total>=2,"Document outline");
  check((await call("inspect_document",{report:"stats"})).totals.words>0,"Statistics");
  check((await call("get_diagnostics")).checked.length>0,"Scanner");
  const target={chapter:"1",revision:first.revision,start:0,end:1};
  const clarification=await call("ask_user",{question:"Which term?"});
  await until(()=>document.querySelector('input[aria-label="Answer"]'),"Question");
  fill(document.querySelector('input[aria-label="Answer"]'),"Fixture");
  await click("Answer");
  check((await call("ask_user",{id:clarification.id})).answer==="Fixture","Question answered");
  await call("guide_user",{...target,action:"highlight"});
  await click("Show in document");
  check(CSS.highlights.has("hightex-agent"),"Temporary highlight");
  await call("report_progress",{text:"Reading"});
  await call("report_progress",{text:""});
  const begin=async(draftId,chapter,action="insert",extra={})=>{
    const source=await read(chapter);
    return call("begin_draft",{draftId,chapter,action,revision:source.revision,...extra});
  };
  const status=draftId=>call("get_draft_status",{draftId});
  await until(()=>paginationKey.getState(editor.state)?.result,"Real editor page layout");
  const scroll=document.getElementById("main-scroll");
  const geometry=node=>{
    // A different viewport origin changes fractional DOMRect rounding at 85%.
    // Compare at the same scroll position without changing the user's viewport.
    const before=scroll.scrollTop;
    scroll.scrollTop=0;
    const paper=node.closest(".page").getBoundingClientRect();
    const rect=node.getBoundingClientRect(), computed=getComputedStyle(node);
    scroll.scrollTop=before;
    return JSON.stringify([rect.left-paper.left,rect.top-paper.top,rect.width,rect.height,computed.fontFamily,
      computed.fontSize,computed.lineHeight,computed.textIndent,computed.textAlign]);
  };
  const beforeReview=JSON.stringify(getEditorChapterBuffer(editor));
  const exportedSource=async()=>{
    const input=await prepareEditorExport(editor,new AbortController().signal);
    return JSON.stringify(input.model.chapters.find(c=>c.id==="1").content);
  };
  const archive=async()=>{
    const {entries}=await captureDocumentArchive(id,editor,current);
    return Object.values(entries).map(bytes=>new TextDecoder().decode(bytes)).join("");
  };
  const committed=await exportedSource();
  const toggleChat=()=>document.querySelector('[aria-label="Agent chat"][aria-expanded]').click();
  toggleChat();
  const chatStatus=()=>document.querySelector(".agent-chat [role=status]")?.textContent;
  await until(()=>chatStatus()==="Waiting for agent","MCP chat opens by default");
  await until(()=>!document.querySelector("[data-sonner-toast]"),"Clear previous connection prompt toast");
  await fixture.preview("chat-start");
  await click("Copy chat prompt");
  await until(()=>document.querySelector(".agent-chat").textContent.includes("Copied"),"Inline prompt confirmation");
  check(copied.includes("wait_for_message") && copied.includes("send_message") && !copied.includes(token),"MCP chat setup");
  fill(document.querySelector(".agent-chat textarea"),"Read the chapter");
  check(button("Send").disabled,"No send before a listener arrives");
  await fixture.abortWait();
  await until(()=>chatStatus()==="Ready for a message","External chat waiting");
  await fixture.abortWait();
  await until(()=>chatStatus()==="Turn ended" && button("Send").disabled,"Dropped HTTP request releases listener");
  check(document.querySelector(".agent-chat textarea").value==="Read the chapter","Keep input on disconnect");
  const incoming=call("wait_for_message",{agent:"External"});
  await until(()=>button("Send") && !button("Send").disabled,"MCP chat ready");
  check((await call("get_document")).chapters.length===2,"Can read while listening");
  await click("Send");
  const delivery=await incoming;
  check(delivery.text==="Read the chapter" && delivery.role==="user","Message on MCP request");
  check(chatStatus()==="Awaiting reply…","Wait before the first reply");
  await call("read_chapter",{chapter:"1"});
  await until(()=>chatStatus()?.includes("Read chapter"),"Display recent MCP activity");
  await call("send_message",{replyTo:delivery.messageId,text:"First ",more:true});
  await until(()=>document.querySelector(".agent-log")?.textContent.includes("First"),"Partial response");
  await until(()=>chatStatus()?.includes("Typing…"),"MCP partial reply shows typing indicator");
  setCurrentLanguage("id");
  renderToolbar();
  await until(()=>chatStatus()?.includes("Sedang mengetik") && chatStatus().includes("Baca bab"),"Localize active turn");
  await wait(180);
  await fixture.preview("chat-typing");
  setCurrentLanguage("en");
  renderToolbar();
  await until(()=>chatStatus()?.includes("Typing…"),"Restore chat language");
  toggleChat();
  await call("send_message",{replyTo:delivery.messageId,text:"response.",part:1});
  toggleChat();
  await until(()=>document.querySelector(".agent-log")?.textContent.includes("First response."),"Reply continued while closed");
  check(!document.querySelector(".agent-activity"),"Clear activity after reply");
  await fixture.preview("chat");
  document.documentElement.classList.add("dark");
  await fixture.compact(true);
  await until(()=>innerWidth===360 && innerHeight===425,"Compact chat window");
  await wait(180);
  const compactChat=document.querySelector(".agent-chat");
  check(compactChat.scrollWidth<=compactChat.clientWidth && button("Send").getBoundingClientRect().bottom<=innerHeight,"Compact chat fits");
  await fixture.preview("compact-chat");
  document.documentElement.classList.remove("dark");
  await fixture.compact(false);
  await until(()=>innerWidth>900,"Restore editor after chat");
  await wait(180);
  editor.commands.setTextSelection({from,to:from+5});
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true}));
  await until(()=>button("Remove attachment"),"Attached selection");
  editor.commands.setTextSelection(from+6);
  const secondWait=call("wait_for_message",{agent:"External"});
  await until(()=>chatStatus()==="Ready for a message","Next turn");
  fill(document.querySelector(".agent-chat textarea"),"Next question");
  await click("Send");
  const next=await secondWait;
  check(next.text.startsWith("Next question") && next.messageId!==delivery.messageId,"Distinct turn");
  const attachmentId=next.text.match(/read_attachment with id ([a-f0-9-]+)/)[1];
  const attachment=await call("read_attachment",{id:attachmentId});
  check(attachment.content[0].text==="@cite" && !button("Remove attachment"),"Attached passage survives cursor movement");
  await call("begin_draft",{chapter:attachment.chapter,draftId:"attached",action:"selection",revision:attachment.revision,attachmentId});
  await call("cancel_draft",{draftId:"attached",revision:0});
  await click("Stop waiting for reply");
  check(!document.querySelector(".agent-activity"),"Clear activity after cancel");
  check((await fixture.call({name:"send_message",args:{replyTo:next.messageId,text:"Late"}})).error,"Reject late reply");
  const selectPanel=async label=>{
    button("Document tools").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
    const item=()=>[...document.querySelectorAll('[role="menuitem"]')].find(el=>el.textContent.trim()===label);
    await until(item,"Panel option "+label);
    item().click();
    await until(()=>button("Back to chat") && !document.querySelector('[role="menu"]'),"Show "+label);
    await wait(80);
  };
  await selectPanel("Document health");
  await until(()=>button("Check again"),"Local health scan");
  check(document.querySelectorAll(".agent-chat [data-health-group]").length===5,"All health checks");
  await fixture.preview("chat-health");
  await click("Back to chat");
  await selectPanel("Writing preferences");
  const memoryField=()=>document.querySelector('textarea[aria-label="Writing preferences"]');
  await until(memoryField,"Preferences editor");
  await fixture.preview("chat-memory");
  fill(memoryField(),"Keep technical terms.");
  await click("Save preferences");
  check((await call("get_document")).writingPreferences==="Keep technical terms.","Preferences exposed for active document");
  check(!JSON.stringify(await writing.state()).includes("Keep technical terms."),"Preferences excluded from access history");
  await click("Back to chat");
  const composer=()=>document.querySelector(".agent-composer textarea");
  fill(composer(),"Explain this");
  await click("Add context");
  const picker=()=>document.querySelector(".agent-composer input");
  await until(picker,"Add context to an existing draft");
  fill(picker(),"Chapter 2");
  await until(()=>document.querySelector('.agent-composer [role="option"]')?.textContent.includes("Chapter 2"),"Filter context independently");
  picker().dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}));
  check(composer().value==="Explain this","Dismiss without changing draft or closing chat");
  fill(composer(),"@Chapter 2");
  const suggestion=()=>document.querySelector('.agent-composer [role="option"]');
  await until(suggestion,"Mention chapter");
  await fixture.preview("chat-context");
  composer().dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
  await until(()=>button("Remove Chapter 2"),"Mention chip");
  fill(composer(),"Explain this");
  const contextWait=call("wait_for_message");
  await click("Send");
  const contextMessage=await contextWait;
  check(contextMessage.text.includes("Keep technical terms.") && contextMessage.text.includes('"chapter":"2"') && contextMessage.text.includes("read_chapter"),"Chapter link and memory sent");
  await call("send_message",{replyTo:contextMessage.messageId,text:"Done."});
  await until(()=>!button("Remove Chapter 2"),"Delivered context cleared");
  await selectPanel("Writing preferences");
  await until(()=>memoryField()?.value==="Keep technical terms.","Saved preferences");
  await click("Clear preferences");
  check(!(await call("get_document")).writingPreferences,"Clear memory");
  await click("Back to chat");
  editor.commands.setTextSelection({from,to:from+5});
  const quickWait=call("wait_for_message");
  await until(()=>chatStatus()==="Ready for a message","Inline ready");
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown",{key:"i",metaKey:true,bubbles:true,cancelable:true}));
  await until(()=>button("Summarize"),"Inline prompt");
  await fixture.preview("inline-ask");
  await click("Summarize");
  const quick=await quickWait;
  check(quick.text.includes("Summarize") && quick.text.includes("read_attachment") && !quick.text.includes("Keep technical terms."),"Quick action with attachment");
  await call("send_message",{replyTo:quick.messageId,text:"Summary."});
  check(text()===initial,"Quick action preserved text and formatting");
  const note=await call("manage_comment",{action:"add",target,text:"Clarify this."});
  await click("Confirm");
  check((await call("list_comments")).items[0].id===note.id,"Approved comment");
  await click("Agent comments · 1");
  await click("Reply");
  fill(document.querySelector('textarea[aria-label="Reply"]'),"Which sentence?");
  await click("Post reply");
  check((await call("list_comments")).items[0].replies[0].text==="Which sentence?","Owner reply in session");
  await call("manage_comment",{action:"reply",id:note.id,text:"The opening sentence."});
  await click("Confirm");
  await until(()=>document.querySelector(".agent-chat").textContent.includes("The opening sentence."),"Approved agent reply");
  await fixture.preview("chat-comments");
  await click("Request edit");
  await until(()=>document.querySelector(".agent-composer textarea")?.value.includes("attached comment"),"Targeted edit prompt");
  check(!document.querySelector(".agent-composer").textContent.includes(note.id),"No technical ids in the composer");
  const editWait=call("wait_for_message");
  await click("Send");
  const editMessage=await editWait;
  check(editMessage.text.includes(note.id) && editMessage.text.includes("list_comments"),"Resolve comment link");
  check((await call("list_comments",{id:note.id})).total===1 && (await call("list_comments",{id:"unknown"})).total===0,"Exact comment lookup");
  await call("send_message",{replyTo:editMessage.messageId,text:"Reviewed."});
  fill(document.querySelector(".agent-composer textarea"),"");
  await call("manage_comment",{action:"resolve",id:note.id});
  await click("Confirm");
  check((await call("list_comments")).items[0].resolved,"Comment resolved");
  const finalWait=call("wait_for_message");
  await click("Cancel wait");
  check((await finalWait).status==="cancelled","Cancel before sending");
  check(!button("Local ACP") && !button("MCP chat"),"Only the connected agent is shown");
  editor.commands.setTextSelection({from,to:from+5});
  editor.view.dom.dispatchEvent(new KeyboardEvent("keydown",{key:"i",ctrlKey:true,bubbles:true,cancelable:true}));
  const ask=()=>document.querySelector('input[aria-label="Ask about selection"]');
  await until(ask,"Inline custom prompt without listener");
  fill(ask(),"Explain this passage");
  ask().form.requestSubmit();
  await until(()=>composer()?.value==="Explain this passage" && button("Remove attachment") && button("Send").disabled,"Keep unsent inline request");
  await click("Remove attachment");
  fill(composer(),"");
  await call("manage_comment",{action:"add",target,text:"Check spelling."});
  await click("Confirm");
  await click("Agent comments · 1");
  await click("Resolve");
  await until(()=>!button("Resolve"),"Resolve in panel");
  check((await call("list_comments")).items.every(item=>item.resolved),"User resolution visible to agent");
  await click("Back to chat");
  toggleChat();
  const motion=window.matchMedia.bind(window);
  const reduced=new EventTarget();
  reduced.matches=false;
  window.matchMedia=query=>query==="(prefers-reduced-motion: reduce)" ? reduced : motion(query);
  const mask=()=>CSS.highlights.get("hightex-draft-pending");
  const hidden=()=>mask() ? Array.from(mask(),range=>range.toString()).join("") : "";
  const caret=()=>document.querySelector(".mcp-caret").style.left;
  await begin("typing","1");
  await until(()=>document.querySelector(".mcp-draft")?.textContent.includes("Preparing draft"),"Preparing feedback");
  const sentence="The manuscript now grows progressively as the agent writes each sentence. ";
  await call("append_draft",{draftId:"typing",revision:0,markdown:sentence.repeat(3)});
  await until(()=>hidden().length>130 && caret(),"One large chunk starts partially hidden");
  const firstTail=hidden().length, firstCaret=caret(), projected=editor.state.doc;
  await until(()=>hidden().length<firstTail-5 && caret()!==firstCaret,"Agent caret follows typing");
  check(projected===editor.state.doc && hidden().length>0 && !editor.isEditable,"Paint only, no extra edits");
  await fixture.preview("typing");
  document.getElementById("main-scroll").dispatchEvent(new WheelEvent("wheel"));
  await click("Follow agent");
  const pending=hidden().length;
  await call("append_draft",{draftId:"typing",revision:1,markdown:"More words."});
  await until(()=>hidden().endsWith("More words."),"Continuous stream");
  check(hidden().length<=pending+11,"No replay of visible text");
  await click("Show all");
  check(!mask() && !button("Show all"),"Skip to end");
  await call("update_draft",{draftId:"typing",revision:2,markdown:"A corrected paragraph."});
  await until(()=>editor.state.doc.textContent.includes("corrected"),"Update after skip");
  check(!mask(),"Skip lasts through correction");
  await click("Cancel draft");
  check(text()===initial && editor.isEditable,"Cancel after typing");
  await begin("revising","1");
  await call("append_draft",{draftId:"revising",revision:0,markdown:"Start old end."});
  await until(()=>editor.state.doc.textContent.includes("Start old end.") && !mask(),"Initial rendering");
  await call("update_draft",{draftId:"revising",revision:1,markdown:"Start "+sentence.repeat(2)+"end."});
  await until(()=>hidden().length>40 && !hidden().includes("Start") && !hidden().includes("end."),"Only reveal correction");
  await call("evaluate_draft",{draftId:"revising",revision:2});
  await until(()=>button("Accept")?.disabled && mask(),"Review waits for animation");
  check(!hidden().includes("end."),"Evaluation retains unchanged suffix");
  await until(()=>!mask() && button("Accept") && !button("Accept").disabled,"Review finishes promptly");
  await click("Reject");
  await begin("cancel-typing","1");
  await call("append_draft",{draftId:"cancel-typing",revision:0,markdown:sentence.repeat(3)});
  await until(()=>mask(),"Animation running");
  await click("Cancel draft");
  check(!mask() && text()===initial && editor.isEditable,"No late frame after cancel");
  reduced.matches=true;
  await begin("reduced-motion","1");
  await call("append_draft",{draftId:"reduced-motion",revision:0,markdown:sentence.repeat(3)});
  await until(()=>editor.state.doc.textContent.includes("progressively"),"Reduced motion shows proposal");
  check(!mask() && !button("Show all"),"No typing for reduced motion");
  await click("Cancel draft");
  window.matchMedia=motion;
  await begin("warning","1");
  await call("append_draft",{draftId:"warning",revision:0,markdown:"## 1.1 Methods\n\n| A | B |\n|---|---|\n| 1 | 2 |"});
  const warning=await call("evaluate_draft",{draftId:"warning",revision:1});
  check(warning.status==="review"&&warning.warnings.length===2,"Nonblocking guidance");
  await router.navigate("/document/fixture/2");
  await click("Cancel");
  await until(()=>router.state.blockers.values().next().value?.state!=="blocked","Stay in current chapter");
  check(router.state.location.pathname==="/document/fixture/1" && (await status("warning")).status==="review","Keep pending review");
  await click("Reject");
  await begin("a","1");
  await call("append_draft",{draftId:"a",revision:0,markdown:"First "});
  await until(()=>document.querySelector("#page .tiptap")?.textContent.includes("First"),"First native chunk");
  await call("append_draft",{draftId:"a",revision:1,markdown:"@cite("});
  await until(()=>document.querySelector(".mcp-draft [role=status]")?.textContent.includes("Waiting"),"Incomplete HTX");
  check(document.querySelector("#page .tiptap").textContent.includes("First"),"Keep valid stream");
  await call("update_draft",{draftId:"a",revision:2,markdown:""});
  await until(()=>text()===initial && !button("Original content"),"Clear partial draft");
  await call("update_draft",{draftId:"a",revision:3,markdown:"First **change**"});
  check((await fixture.call({name:"append_draft",args:{draftId:"a",revision:1,markdown:"duplicate"}})).error,"Stale chunk");
  await until(()=>document.querySelector("#page strong")?.textContent==="change","Streaming bold");
  check(document.querySelector("#page .mcp-caret") && !button("Accept"),"Agent caret before evaluation");
  const streaming=geometry(document.querySelector("#page strong").parentElement);
  await click("Original content");
  check(text()===initial,"Original visible");
  await click("Show proposal");
  check(text()!==initial && JSON.stringify(getEditorChapterBuffer(editor))===beforeReview,"Live preview keeps save buffer");
  await events.update({editor});
  check(!(await read("1")).markdown.includes("First") && !JSON.stringify(await db.chapters.get("fixture.1")).includes("First"),"Read tools and storage exclude proposal");
  await call("evaluate_draft",{draftId:"a",revision:4});
  await until(()=>document.querySelector("#page strong"),"Rendered HTX");
  await until(()=>button("Accept")&&!button("Accept").disabled,"Final proposal rendered");
  check(geometry(document.querySelector("#page strong").parentElement)===streaming,"Stream and review geometry");
  check(await exportedSource()===committed && !(await archive()).includes("First"),"PDF input and .hightex archive use approved content");
  renderChapter(true);
  await until(()=>!editor.options.editable,"PDF editing lock");
  await click("Reject");
  check(!editor.isEditable && !editor.view.dom.inert,"Ending review keeps PDF lock");
  renderChapter();
  await until(()=>editor.isEditable,"PDF unlock after review");
  check(!document.querySelector(".mcp-caret,.mcp-range"),"Preview cleanup");
  check(text()===initial && (await status("a")).status==="rejected","Rejection");
  await begin("rollback","1");
  const failedRef=await call("import_references",{draftId:"rollback",revision:0,bibtex:bib.replace("knuth2025","rollback").replace("Algorithms","Rollback test")});
  await call("append_draft",{draftId:"rollback",revision:1,markdown:"Test @cite("+failedRef.keys[0]+")."});
  await call("evaluate_draft",{draftId:"rollback",revision:2});
  const rejectSave=()=>{throw Error("Test save failure")};
  db.chapters.hook("updating",rejectSave);
  await click("Accept");
  await until(()=>document.querySelector(".mcp-draft [role=alert]")?.textContent.includes("Test save failure"),"Surface write failure");
  db.chapters.hook("updating").unsubscribe(rejectSave);
  check((await fixture.call({name:"get_draft_status",args:{draftId:"rollback"}})).result.status==="error"&&await db.cite.count()===count,"Failed save rolls back references");
  await click("Cancel draft");
  check(text()===initial && editor.isEditable,"Restore after failure");
  await begin("b","1");
  const canvas=document.createElement("canvas");
  const paint=canvas.getContext("2d");
  paint.fillStyle="#e2f1f0";paint.fillRect(0,0,300,150);
  paint.fillStyle="#0d9488";[30,60,45,80,106].forEach((height,i)=>paint.fillRect(35+50*i,126-height,28,height));
  const base64=canvas.toDataURL().split(",")[1];
  const refs=await call("import_references",{draftId:"b",revision:0,bibtex:bib.replace("knuth2025","jones").replace("Knuth","Jones").replace("Algorithms","Graphs")});
  const key=refs.keys[0];
  await call("import_image",{draftId:"b",revision:1,name:"plot.png",base64});
  const markdown="Study @cite("+key+") and $x^2$.\n\n@figure(id=diagram)\n  @image(plot.png, width=300)\n  @caption(Plot)\n\n@figure(id=data)\n  @caption(Results)\n  @table\n    | A | B |\n    |---|---|\n    | 1 | 2 |\n\n@equation(id=energy)\n  E = mc^2";
  await call("append_draft",{draftId:"b",revision:2,markdown});
  await until(()=>document.querySelector("#page table")&&document.querySelector("#page .katex")&&document.querySelector("#page img[data-image-id]"),"Native academic stream");
  const positions=selector=>[".tiptap > p:nth-child(3)","table","figcaption","[data-latex]","img[data-image-id]"].map(item=>geometry(document.querySelector(selector+" "+item)));
  await until(()=>document.querySelector("#page [data-image-status=ready]") && !paginationKey.getState(editor.state)?.pending,"Staged image and layout");
  const streamScroll=scroll.scrollTop;
  const streamed=positions("#page");
  await wait(410);
  await fixture.preview();
  await call("evaluate_draft",{draftId:"b",revision:3});
  await until(()=>button("Accept")&&!button("Accept").disabled,"Native preview");
  await click("HTX");
  check(document.querySelector(".mcp-draft pre")?.getBoundingClientRect().height>0,"Read HTX without a native summary");
  await click("HTX");
  await until(()=>!document.querySelector(".mcp-draft pre")?.getBoundingClientRect().height,"Collapse HTX");
  const reviewed=positions("#page");
  check(JSON.stringify(reviewed)===JSON.stringify(streamed),"Stream and review content geometry "+JSON.stringify([streamScroll,streamed,scroll.scrollTop,reviewed]));
  check(await db.cite.count()===count && await db.images.count()===0 && JSON.stringify(getEditorChapterBuffer(editor))===beforeReview,"Resources remain staged");
  const reviewedEditor=editor;
  renderChapter(true);
  await until(()=>!editor.options.editable,"PDF lock during review");
  renderChapter();
  await until(()=>editor.options.editable,"PDF unlock restores base option");
  await wait(80);
  check(!editor.isEditable && editor.view.dom.inert,"Locked while reviewing");
  await click("Accept");
  await saved();
  check(editor===reviewedEditor && editor.isEditable && editor.view.dom.isContentEditable && !editor.view.dom.inert,
    "Unlock after acceptance across React render, options="+editor.options.editable+" view="+editor.view.editable+" inert="+editor.view.dom.inert);
  check((await status("b")).status==="accepted" && await db.cite.count()===count+1 && await db.images.count()===1,"Accepted resources");
  await until(()=>paginationKey.getState(editor.state)?.result && !paginationKey.getState(editor.state)?.pending,"Accepted page layout");
  const pageInfo=await call("inspect_layout",{view:"page_count"});
  check(pageInfo.pages>0,"Official page count "+JSON.stringify(pageInfo));
  const pageContent=await call("inspect_layout",{view:"content",page:1,revision:pageInfo.revision});
  check(pageContent.items.length>0,"Page content");
  const preview=await call("inspect_layout",{view:"preview",page:1});
  check(preview.mimeType==="image/png","Page preview");
  const images=await call("list_images");
  const image=await call("read_image",{name:images[0]});
  check(image.bytes>0 && image.mimeType.startsWith("image/"),"Image response");
  check((await call("inspect_document",{report:"citation_usage"})).total>0,"Citations");
  const mixed=new WritingSession(id,()=>editor,open,()=>{});
  editor.commands.setTextSelection({from,to:editor.state.doc.content.size-1});
  await mixed.attachments.capture();
  const passage=mixed.attachments.current;
  check(passage.count>1 && passage.images.length===1 && passage.references.length===1,"Mixed passage with image and citation");
  const tableLink=(await mixed.attachments.choices()).find(link=>link.tool==="read_table");
  check(tableLink?.label==="Table 1.1","Use editor table numbering");
  const table=await call("read_table",tableLink.args);
  check(table.rows===2 && table.caption==="Results","Table and caption");
  mixed.dispose();
  const acceptedGeometry=positions("#page");
  check(JSON.stringify(acceptedGeometry)===JSON.stringify(streamed),"Content geometry "+JSON.stringify(streamed)+" vs "+JSON.stringify(acceptedGeometry));
  check((await exportedSource()).includes("diagram") && (await archive()).includes("diagram"),"Accepted assets in PDF input and archive");
  const result=await read("1");
  check(result.markdown.includes("@cite") && result.markdown.includes("diagram"),"HTX reading");
  check(document.activeElement===editor.view.dom,"Manual editing focus restored");
  editor.commands.setTextSelection(from);
  check(document.execCommand("insertText",false,"Typed "),"Native input after approval");
  await until(()=>editor.state.doc.textContent.includes("Typed "),"ProseMirror receives native input");
  await saved();
  check(JSON.stringify(await db.chapters.get("fixture.1")).includes("Typed "),"Manual edit persisted");
  const stale=await fixture.call({name:"begin_draft",args:{chapter:"1",draftId:"old-source",action:"insert",revision:result.revision}});
  check(stale.error?.includes("read_chapter") && editor.isEditable,"Reject outdated chapter with recovery guidance");
  const fresh=await read("1");
  check(fresh.markdown.includes("Typed ") && fresh.revision!==result.revision,"New revision after typing");
  await call("begin_draft",{chapter:"1",draftId:"after-typing",action:"insert",revision:fresh.revision});
  await call("append_draft",{draftId:"after-typing",revision:0,markdown:"Another proposal."});
  await call("evaluate_draft",{draftId:"after-typing",revision:1});
  renderChapter();
  await click("Reject");
  check((await status("after-typing")).status==="rejected" && editor.isEditable && editor===reviewedEditor,"Another proposal without reload");
  check(text().includes("Typed ") && !text().includes("Another proposal."),"Keep manual input");
  editor.commands.undo();
  await saved();
  check(!text().includes("Typed ") && text().includes("diagram"),"Undo manual input separately");
  await begin("pages","1");
  await call("append_draft",{draftId:"pages",revision:0,markdown:"@pagebreak\n\nSecond page."});
  await until(()=>document.querySelectorAll("#page .editor-pagination-sheet").length===2,"Page break while streaming");
  const pageTwo=geometry(document.querySelector("#page .tiptap > p:last-child"));
  await call("evaluate_draft",{draftId:"pages",revision:1});
  await click("Accept");
  await until(()=>paginationKey.getState(editor.state)?.result?.pages===2,"Accepted page break");
  const paginated=await call("inspect_layout",{view:"page_count"});
  check(paginated.pages===2 && paginated.revision!==pageInfo.revision,"Official page count after reflow");
  const expiredPage=await fixture.call({name:"inspect_layout",args:{view:"content",revision:pageInfo.revision}});
  check(expiredPage.error,"Reject stale page read");
  const secondPage=await call("inspect_layout",{view:"content",page:2,revision:paginated.revision});
  check(JSON.stringify(secondPage.items).includes("Second page.") && !JSON.stringify(secondPage.items).includes("diagram"),"Page 2 maps to source");
  const finalPage=geometry(document.querySelector("#page .tiptap > p:last-child"));
  check(pageTwo===finalPage,"Page 2 position "+pageTwo+" vs "+finalPage);
  check(editor===reviewedEditor && editor.isEditable && (await status("pages")).status==="accepted","Second approval without reload");
  await checkToast("Changes applied");
  await click("Undo");
  await until(()=>paginationKey.getState(editor.state)?.result?.pages===1,"Toast undo page break");
  const accepted=text();
  await begin("move","1","move",{start:0,end:1,destination:2});
  await call("evaluate_draft",{draftId:"move",revision:0});
  await click("Accept");
  check(editor.state.doc.child(2).attrs.id==="para-1","Move preserves IDs");
  editor.commands.undo();
  check(text()===accepted,"Undo move");
  editor.commands.redo();
  await click("MCP");
  check(getComputedStyle(popup()).getPropertyValue("--tw-enter-scale").trim()==="1","Stable select anchor");

  await showIndonesian("undo");
  await click("Undo last MCP edit across chapters");
  check(text()===accepted,"Session Undo move");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  await begin("c","2");
  check(current.getChapter()==="2","Cross-chapter navigation");
  toggleChat();
  await until(()=>document.querySelector(".agent-log")?.textContent.includes("First response."),"MCP chat across chapters");
  toggleChat();
  await call("append_draft",{draftId:"c",revision:0,markdown:"See @ref(diagram)."});
  await call("evaluate_draft",{draftId:"c",revision:1});
  await click("Accept");
  check(text().includes("refComponent"),"Accepted cross reference");
  await click("MCP");
  await click("Undo last MCP edit across chapters");
  check(!text().includes("refComponent"),"Undo second chapter");
  await click("Undo last MCP edit across chapters");
  await until(()=>editor && current.getChapter()==="1" && text()===initial,"Undo first chapter");
  await saved();
  check((await db.chapters.get("fixture.1")).content.length===1,"Restore stored source without generated title");
  document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
  editor.commands.setTextSelection({from,to:from+"@cite(knuth2025)".length});
  const selection=await call("read_selection");
  editor.commands.setTextSelection(from+1);
  const staleSelection=await fixture.call({name:"begin_draft",args:{draftId:"stale-selection",chapter:"1",action:"selection",revision:selection.revision}});
  check(staleSelection.error?.includes("read_selection") && editor.isEditable,"Reject changed selection and keep editing");
  editor.commands.setTextSelection({from,to:from+"@cite(knuth2025)".length});
  await call("begin_draft",{draftId:"inline",chapter:"1",action:"selection",revision:selection.revision});
  await call("update_draft",{draftId:"inline",revision:0,markdown:"@cite(unknown)"});
  const invalid=await fixture.call({name:"evaluate_draft",args:{draftId:"inline",revision:1}});
  check(invalid.result.status==="error" && text()===initial,"Missing resource validation");
  await call("update_draft",{draftId:"inline",revision:1,markdown:"**fixed**"});
  await call("evaluate_draft",{draftId:"inline",revision:2});
  const locked=await fixture.call({name:"update_draft",args:{draftId:"inline",revision:2,markdown:"surprise"}});
  check(locked.error,"Reviewed content is locked");
  await click("Accept");
  check(editor.state.doc.textContent.includes("See fixed."),"Replace only selection");
  editor.commands.undo();
  check(text()===initial,"Ordinary Undo after MCP");
  await begin("stale","1","replace",{start:0,end:1});
  await call("append_draft",{draftId:"stale",revision:0,markdown:"Replacement"});
  await call("evaluate_draft",{draftId:"stale",revision:1});
  await until(()=>button("Accept"),"Approval button");
  editor.commands.insertContent("manual change");
  check(!editor.state.doc.textContent.includes("manual change"),"Reject manual change during review");
  await click("Reject");
  check(text()===initial && editor.isEditable,"Restore unlocked editor");
  editor.commands.insertContent("manual change");
  await begin("remove","1","delete",{start:0,end:1});
  await call("evaluate_draft",{draftId:"remove",revision:0});
  await click("Accept");
  check(!editor.state.doc.textContent.includes("manual change"),"Delete reviewed range");
  editor.commands.insertContent("more edits");
  const changed=text();
  await click("MCP");
  await click("Undo last MCP edit across chapters");
  check(text()===changed,"MCP Undo cannot overwrite manual changes");
  await begin("disconnect","1");
  await call("append_draft",{draftId:"disconnect",revision:0,markdown:"Temporary draft"});
  await until(()=>editor.state.doc.textContent.includes("Temporary draft"),"Live before stop");
  await click("Stop MCP");
  check(text()===changed && editor.isEditable,"Session stop restores chapter");
  check(await fixture.closed(),"Revoked");
  await permissions();
  document.querySelector('input[value="readOnly"]').click();
  await click("Start connection");
  await until(()=>button("Stop MCP"),"Read-only running");
  const login=fixture.signIn();
  await until(()=>button("Allow access") && document.body.textContent.includes("Visual Studio Code"),"OAuth consent");
  fill(document.querySelector("input[type=password]"),password);
  await wait(50);
  await click("Allow access");
  await login;
  await click("MCP");
  await until(()=>button("Connection details"),"OAuth connected");
  const info=await call("get_document");
  check(info.mode==="readOnly" && !info.canWrite && (await read("1")).revision,"Read-only access");
  console.info("Fixture: loopback OAuth and read-only tools passed");
  await click("Stop MCP");
  check(await fixture.closed(),"Read-only revoked");
  let opened;
  window.editor.open=async key=>{opened=key};
  await permissions();
  document.querySelector('input[value="workspace"]').click();
  await click("Create and open working version");
  await until(()=>opened,"Working copy window requested");
  const copy=await db.documents.get(opened);
  check(copy.agentWorkspace && copy.parentId===id && copy.parentRevision && opened!==id,"Workspace is a new version");
  check(!(await db.documents.get(id)).agentWorkspace && !button("Stop MCP"),"No authorization on Main");
  await db.documents.put({...owner.doc,id:"parent"});
  Object.assign(owner.doc,{parentId:"parent",parentRevision:"base",branchName:"Working copy"});
  await db.documents.put(owner.doc);
  renderToolbar();
  await click("MCP");
  await permissions();
  document.querySelector('input[value="workspace"]').click();
  await click("Start connection");
  await until(()=>button("Stop MCP"),"Workspace running");
  check(!button("Copy configuration"),"OAuth setup remembered for this workspace");
  await authorize();
  check((await call("get_document")).mode==="workspace","Workspace mode");
  check((await fixture.call({name:"read_attachment",args:{id:attachmentId}})).error,"No prior attachments");
  const keep=await call("create_checkpoint");
  await click("Confirm");
  await until(()=>!button("Confirm"),"Checkpoint saved");
  check((await call("ask_user",{id:keep.id})).status==="accepted","User-approved checkpoint");
  const points=await call("get_changes",{view:"history"});
  check(points.total>0,"Recovery point available");
  const changes=await call("get_changes",{before:points.items[0].id,view:"summary"});
  check(!changes.conflict,"Compare with authorized checkpoint");
  for(const chapter of ["1","2"]){
    const draftId="auto-"+chapter;
    const revision=(await read(chapter)).revision;
    await call("begin_draft",{draftId,chapter,revision,action:"insert"});
    await call("append_draft",{draftId,revision:0,markdown:"Saved to working copy "+chapter});
    await call("evaluate_draft",{draftId,revision:1});
    await until(()=>editor.isEditable && !document.querySelector(".mcp-draft"),"Auto save "+chapter);
    const receipt=await call("get_draft_status",{draftId});
    check(receipt.status==="accepted" && receipt.target==="branch","Workspace receipt");
    await call("evaluate_draft",{draftId,revision:1});
    check((await read(chapter)).markdown.split("Saved to working copy "+chapter).length===2,"Saved once");
  }
  await call("request_review");
  check(!(await call("get_document")).canWrite,"Review pauses edits");
  const changedChapters=await call("get_changes",{view:"summary",before:points.items[0].id});
  check(changedChapters.items.filter(i=>i.section==="chapters").length===2,"Checkpoint comparison across both chapters");
  check((await fixture.call({name:"get_changes",args:{before:"unrelated"}})).error,"Deny unrelated checkpoint");
  const blocked=await fixture.call({name:"begin_draft",args:{draftId:"paused",chapter:"2",revision:(await read("2")).revision,action:"insert"}});
  check(blocked.error?.includes("paused"),"Review rejects edits");
  if(!button("Resume editing")) await click("MCP");
  await click("Resume editing");
  check((await call("get_document")).canWrite,"Resume");
  await click("MCP");
  await until(()=>!document.querySelector(".mcp-popup"),"Popup closed");
  toggleChat();
  await call("request_review");
  const question=call("wait_for_message",{agent:"External"});
  await until(()=>button("Ask only"),"Review actions");
  fill(document.querySelector(".agent-chat textarea"),"What changed?");
  await click("Ask only");
  const inquiry=await question;
  check(inquiry.text==="What changed?" && (await call("get_document")).reviewing,"Questions preserve review");
  await call("send_message",{replyTo:inquiry.messageId,text:"I updated the first two chapters."});
  const clickChat=async label=>{
    const target=()=>[...document.querySelectorAll(".agent-chat button")].find(b=>b.textContent.trim()===label);
    await until(()=>target()&&!target().disabled,"Chat action "+label);
    target().click();
    await wait(50);
  };
  await clickChat("Revisions");
  await until(()=>document.querySelector(".agent-chat")?.textContent.includes("Chapter 2"),"Revision view");
  check(!document.querySelector(".agent-chat summary"),"No native summary");
  await fixture.preview("chat-revisions");
  await clickChat("MCP chat");
  const retry=call("wait_for_message",{agent:"External"});
  fill(document.querySelector(".agent-chat textarea"),"coba lagi");
  await until(()=>button("Resume & send") && !button("Resume & send").disabled,"Ready for follow-up");
  setCurrentLanguage("id");
  renderToolbar();
  await until(()=>button("Lanjutkan & kirim"),"Indonesian resume");
  const sendBox=button("Lanjutkan & kirim").getBoundingClientRect();
  check(button("Lanjutkan & kirim").contains(document.elementFromPoint(sendBox.x+10,sendBox.y+8)),"Resume is unobstructed");
  await fixture.preview("chat-review");
  setCurrentLanguage("en");
  renderToolbar();
  await until(()=>button("Resume & send"),"Restore English for follow-up");
  document.querySelector(".agent-chat textarea").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
  const resumed=await retry;
  const unlocked=await call("get_document");
  check(resumed.text==="coba lagi" && unlocked.canWrite && !unlocked.reviewing,"MCP resumes before the next tool");
  await call("begin_draft",{draftId:"resumed",chapter:"2",revision:(await read("2")).revision,action:"insert"});
  await call("cancel_draft",{draftId:"resumed",revision:0});
  await call("send_message",{replyTo:resumed.messageId,text:"Ready."});
  await call("request_review");
  await clickChat("Review changes");
  await until(()=>document.querySelector("[role=dialog]"),"Open comparison during review");
  await click("Resume editing");
  await until(()=>!document.querySelector("[role=dialog]"),"Resume closes comparison");
  check((await call("get_document")).canWrite,"Resume directly in Compare");
  toggleChat();
  await click("MCP");
  await click("Stop MCP");
  check(await fixture.closed(),"Workspace revoked");
  console.info("Fixture: workspace revoked, starting ACP");
  await click("Start connection");
  await until(()=>button("Stop MCP"),"New ACP grant");
  await click("MCP");
  toggleChat();
  await click("Local ACP");
  const config=await fixture.agentConfig();
  console.info("Fixture: ACP config ready");
  await until(()=>document.querySelector(".agent-chat form"),"Agent form");
  const [name,path]=document.querySelectorAll(".agent-chat input");
  fill(name,"Test");fill(path,config.executable);fill(document.querySelector(".agent-chat textarea"),config.argument);
  await click("Connect agent");
  await until(()=>document.querySelector('input[type=password]'),"ACP verification");
  fill(document.querySelector('input[type=password]'),password);
  await click("Allow access");
  await until(()=>button("Send"),"Connected agent");
  console.info("Fixture: ACP connected");
  fill(document.querySelector(".agent-chat textarea"),"wait");
  await click("Send");
  await until(()=>chatStatus()==="Awaiting reply…","ACP waiting indicator");
  await click("Stop response");
  await until(()=>button("Send") && !document.querySelector(".agent-activity"),"ACP cancel clears activity");
  fill(document.querySelector(".agent-chat textarea"),"Read fixture");
  await click("Send");
  await until(()=>chatStatus()?.includes("Read document overview"),"ACP running tool");
  await until(()=>chatStatus()==="Typing…","ACP streaming indicator");
  await until(()=>document.querySelector(".agent-log")?.textContent.includes("Writing 1") &&
    !document.querySelector(".agent-activity"),"Chat via MCP");
  const paragraphStart=editor.state.doc.firstChild.nodeSize+1;
  editor.commands.setTextSelection({from:paragraphStart,to:editor.state.doc.content.size-1});
  await click("Add to chat");
  await until(()=>button("Remove attachment"),"ACP passage");
  await click("Remove attachment");
  await until(()=>!button("Remove attachment"),"Removed passage");
  await click("Add to chat");
  await until(()=>button("Remove attachment"),"ACP reattached");
  fill(document.querySelector(".agent-chat textarea"),"Read attachment");
  await click("Send");
  await until(()=>document.querySelector(".agent-log")?.textContent.includes("Received selection"),"ACP reads selection");
  toggleChat();
  await click("MCP");
  await click("Stop MCP");
  root.unmount();
  router.dispose();
  content.unmount();
  editor.destroy();
  return "HTX manual, streaming, review, resources, cross-chapter Undo and revoke passed";
};
</script></body></html>`;

app.whenReady().then(async () => {
  const project = path.resolve(__dirname, "../..");
  const vite = await (await import("vite")).createServer({
    configFile: false, root: project, cacheDir: path.join(dir, "vite"),
    plugins: [(await import("@vitejs/plugin-react")).default(),(await import("@tailwindcss/vite")).default()],
    resolve: { alias: { "@": path.join(project, "src") } },
    server: { middlewareMode: true, hmr: false }, logLevel: "error",
  });
  const server = createServer(async (req, res) => {
    if (req.url !== "/") return vite.middlewares(req, res);
    res.setHeader("content-type", "text/html");
    res.end(await vite.transformIndexHtml("/", html));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const win = new BrowserWindow({ show: false, width: 1040, height: 860, webPreferences: { preload, backgroundThrottling: false } });
  if (!protectionOnly) connect(win);
  else ipcMain.handle("fixture:press", async (_,x,y)=>{
    for (const type of ["mouseDown","mouseUp"]) win.webContents.sendInputEvent({type,button:"left",clickCount:1,x,y});
    for (const type of ["keyDown","char","keyUp"]) win.webContents.sendInputEvent({type,keyCode:"a"});
  });
  let errors = 0;
  win.webContents.on("console-message", e => {
    if (e.level === "error") { ++errors; console.error(e.message); }
    if (e.message.startsWith("Fixture:")) console.log(e.message);
  });
  const size = win.getContentSize();
  ipcMain.handle("fixture:compact", (_,enabled) => {
    if (enabled) win.setContentSize(360, 425);
    else win.setContentSize(...size);
  });
  ipcMain.handle("fixture:preview", async (_,view) => {
    let bounds;
    if (["enable","connect","prompts","launch","undo"].includes(view)) {
      const { right, bottom } = await win.webContents.executeJavaScript(
        'document.querySelector(".mcp-popup").getBoundingClientRect().toJSON()'
      );
      bounds = { x: 0, y: 0, width: Math.ceil(right) + 14, height: Math.ceil(bottom) + 18 };
    } else if (view==="mcp-selection" || view==="selection-toolbar") {
      const box=await win.webContents.executeJavaScript(
        'document.querySelector(".agent-ask,.selection-bubble").getBoundingClientRect().toJSON()'
      );
      bounds={x:Math.floor(box.x)-36,y:Math.floor(box.y)-64,width:Math.ceil(box.width)+112,height:Math.ceil(box.height)+100};
    } else if (view==="draft-lock") {
      bounds = { x: 630, y: 0, width: 410, height: 170 };
    } else if (view==="comparison-lock") {
      bounds = { x: 0, y: 30, width: 1040, height: 240 };
    } else if (view?.startsWith("chat")) {
      bounds = { x: 630, y: 40, width: 410, height: 820 };
    }
    const screenshot = await win.webContents.capturePage(bounds);
    const file = path.join(dir, view ? view+".png" : "preview.png");
    writeFileSync(file, (mcpUI ? screenshot.resize({width:bounds?.width ?? win.getContentSize()[0]}) : screenshot).toPNG());
    console.log(file);
  });
  try {
    await win.loadURL(`http://127.0.0.1:${server.address().port}/`);
    const report = await win.webContents.executeJavaScript("window.run().catch(e=>e.stack)", true);
    console.log(report);
    process.exitCode = !errors && report.endsWith("passed") ? 0 : 1;
  } finally {
    win.destroy();
    server.close();
    await vite.close();
    clearTimeout(limit);
  }
  app.exit(process.exitCode);
}).catch(e => { console.error(e); app.exit(1); });
