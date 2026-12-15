// Explicit packaged macOS smoke. Pauses before main startup to isolate every data path.
// No build, install, updater download, protocol registration or production connection.
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { zipSync, strToU8, unzipSync, strFromU8 } from "fflate";
import { extractFile } from "@electron/asar";
import { PDFDocument } from "pdf-lib";

const { values } = parseArgs({
  options: {
    app: { type: "string" },
    pdf: { type: "boolean" },
    diagnose: { type: "boolean" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/macos-candidate-smoke.integration.ts --app /path/HighTex.app [--pdf | --diagnose]\nStarts the explicit local candidate with temporary data, paused main-process isolation, blocked external connections and fixture dialogs. --pdf selects only packaged PDF export; --diagnose records readiness state without exporting. Does not install or build.",
  );
  process.exit(0);
}
assert.equal(process.platform, "darwin");
assert.ok(values.app, "Provide an explicit candidate bundle");
const bundle = path.resolve(values.app),
  executable = path.join(bundle, "Contents/MacOS/HighTex");
assert.ok(existsSync(executable));
const versionResult = spawnSync(
  "/usr/libexec/PlistBuddy",
  [
    "-c",
    "Print :CFBundleShortVersionString",
    path.join(bundle, "Contents/Info.plist"),
  ],
  { encoding: "utf8" },
);
assert.equal(versionResult.status, 0);
const expectedVersion = versionResult.stdout.trim();
assert.match(expectedVersion, /^\d+\.\d+\.\d+-rc\.\d+$/);
const archive = path.join(bundle, "Contents/Resources/app.asar");
const entry = extractFile(archive, "dist-electron/index.js").toString();
const mainChunkMatch = /import\s+"\.\/(index-[^"]+\.js)"/.exec(entry);
assert.ok(mainChunkMatch, "Locate compiled main chunk");
const mainChunk = mainChunkMatch[1];
const mainSource = extractFile(
  archive,
  "dist-electron/" + mainChunk,
).toString();
const startupLine = mainSource
  .split("\n")
  .findIndex((line) => /^\w+\(\)\.catch\(/.test(line));
assert.ok(
  startupLine >= 0,
  "Locate compiled main invocation before workspace initialization",
);
assert.ok(
  existsSync(path.join(bundle, "Contents/Resources/category-backup.json")),
  "Package must include offline categories",
);
const categories = JSON.parse(
  readFileSync(
    path.join(bundle, "Contents/Resources/category-backup.json"),
    "utf8",
  ),
).data;
const category = categories.find((item: Category) => item.variant === "thesis");
assert.ok(category?.chapters.length);
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-packaged-smoke-"));
const profile = path.join(artifacts, "profile"),
  files = path.join(artifacts, "files");
mkdirSync(profile);
mkdirSync(files);
const documentId = "candidate-smoke",
  source = path.join(files, "Candidate test.hightex");
const chapterId = String(category.chapters[0].chapter);
writeFileSync(
  source,
  zipSync({
    "manifest.json": strToU8(
      JSON.stringify({
        schema_version: 2,
        format: "json",
        document: {
          id: documentId,
          title: { id: "Local candidate smoke" },
          category: String(category.id),
        },
      }),
    ),
    [`files/chapters/${chapterId}.json`]: strToU8(
      JSON.stringify([
        {
          type: "paragraph",
          attrs: { id: "smoke-paragraph" },
          content: [{ type: "text", text: "Candidate original content." }],
        },
      ]),
    ),
  }),
);
const report = {
  complete: false,
  checks: [] as string[],
  failure: undefined as string | undefined,
  artifacts,
  bundle,
  category: { id: category.id, chapter: chapterId },
  runtime: {} as unknown,
  runs: [] as unknown[],
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "packaged-smoke.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const trace = (message: string) =>
  writeFileSync(path.join(artifacts, "inspector-trace.log"), message + "\n", {
    flag: "a",
  });
const check = (message: string) => {
  report.checks.push(message);
  save();
};
const until = async (
  condition: () => Promise<unknown> | unknown,
  label: string,
  timeout = 18000,
) => {
  const deadline = Date.now() + timeout;
  while (!(await condition())) {
    if (Date.now() >= deadline) throw Error("Timed out: " + label);
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
};
class Inspector {
  private next = 0;
  private pending = new Map<
    number,
    {
      resolve(value: any): void;
      reject(error: Error): void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  paused = false;
  callFrameId?: string;
  constructor(private socket: WebSocket) {
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      trace(
        `received ${message.method ?? message.id}${message.error ? ": " + message.error.message : ""}`,
      );
      if (message.method === "Debugger.paused") {
        this.paused = true;
        this.callFrameId = message.params.callFrames[0].callFrameId;
      }
      if (!message.id) return;
      const request = this.pending.get(message.id);
      if (!request) return;
      clearTimeout(request.timer);
      this.pending.delete(message.id);
      if (message.error) request.reject(Error(message.error.message));
      else request.resolve(message.result);
    });
  }
  call(method: string, params: object = {}): Promise<any> {
    trace(`sending ${method}`);
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(Error("Inspector timeout: " + method));
      }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression: string) {
    // Keep awaited promises reachable while Node's inspector crosses Electron IPC.
    const value = await this.call("Runtime.evaluate", {
      expression: `globalThis.__smokeAwaited=(${expression})`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (value.exceptionDetails)
      throw Error(
        value.exceptionDetails.exception?.description ??
          value.exceptionDetails.text,
      );
    return value.result?.value;
  }
  close() {
    this.socket.close();
  }
}
let child: ChildProcess | undefined, inspector: Inspector | undefined;
const bootstrap = `
globalThis.__smokeRequire=process.getBuiltinModule('module').createRequire(process.execPath);
globalThis.__smokeElectron=__smokeRequire('electron');globalThis.__smoke={errors:[],blocked:[],dialogs:[],ready:[],protocolRegistrations:0};
const {app,session,dialog,shell}=__smokeElectron,fs=__smokeRequire('node:fs');
const handle=__smokeElectron.ipcMain.handle.bind(__smokeElectron.ipcMain);__smokeElectron.ipcMain.handle=(channel,listener)=>handle(channel,channel==='editor:ready'?async(event,...args)=>{const result=await listener(event,...args);__smoke.ready.push({sender:event.sender.id,source:!!args[1]});return result}:listener);
for(const [name,value] of Object.entries(${JSON.stringify({ userData: profile, sessionData: profile, logs: path.join(profile, "logs"), crashDumps: path.join(profile, "crashes"), downloads: files })})) {fs.mkdirSync(value,{recursive:true});app.setPath(name,value)}
app.setAsDefaultProtocolClient=()=>{__smoke.protocolRegistrations++;return true};
dialog.showSaveDialog=async(windowOrOptions,maybeOptions)=>{const options=maybeOptions??windowOrOptions;const filePath=${JSON.stringify(files)}+'/'+(options?.filters?.some(item=>item.extensions.includes('pdf'))?'Saved candidate.pdf':'Saved candidate.hightex');__smoke.dialogs.push({kind:'save',filePath});return{canceled:false,filePath}};
dialog.showMessageBox=async(_window,options)=>{__smoke.dialogs.push({kind:'message',message:options.message,buttons:options.buttons});return{response:options.buttons?.some(value=>/save|simpan/i.test(value))?0:options.cancelId??0,checkboxChecked:false}};
dialog.showErrorBox=(title,content)=>__smoke.errors.push({kind:'errorBox',title,content});
shell.openExternal=async()=>{throw Error('External links disabled during packaged smoke')};
const nativeFetch=globalThis.fetch;globalThis.fetch=(input,...rest)=>{const url=new URL(typeof input==='string'?input:input.url??input.href);if(!['localhost','127.0.0.1','::1'].includes(url.hostname)){__smoke.blocked.push({transport:'fetch',host:url.hostname});return Promise.reject(Error('External connection blocked by smoke harness'))}return nativeFetch(input,...rest)};
for(const name of ['node:http','node:https']){const module=__smokeRequire(name),request=module.request;module.request=function(...args){const value=args[0],host=typeof value==='string'?new URL(value).hostname:value?.hostname??value?.host??'';if(host&&!['localhost','127.0.0.1','::1'].includes(host)){__smoke.blocked.push({transport:name,host});throw Error('External connection blocked by smoke harness')}return request.apply(this,args)}}
app.once('ready',()=>session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>{__smoke.blocked.push({transport:'chromium',host:new URL(details.url).hostname});callback({cancel:true})}));
process.on('unhandledRejection',error=>__smoke.errors.push({kind:'unhandledRejection',message:String(error)}));
app.on('browser-window-created',(_event,window)=>{window.webContents.on('preload-error',(_event,_path,error)=>__smoke.errors.push({kind:'preload',message:error.message}));window.webContents.on('render-process-gone',(_event,details)=>__smoke.errors.push({kind:'rendererGone',reason:details.reason}));});
return JSON.stringify({userData:app.getPath('userData'),isPackaged:app.isPackaged,version:app.getVersion(),execPath:process.execPath});`;
async function launch(run: number) {
  let stderr = "",
    endpoint: string | undefined;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.DEV_MODE;
  delete env.VITE_DEV_SERVER_URL;
  env.HIGHTEX_MODE = "production";
  env.DOTENV_CONFIG_PATH = path.join(artifacts, "no-environment-file");
  child = spawn(executable, ["--inspect-brk=127.0.0.1:0", "--disable-gpu"], {
    cwd: artifacts,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  writeFileSync(path.join(artifacts, `run-${run}.pid`), String(child.pid));
  child.stderr!.on("data", (data) => {
    stderr += String(data);
    endpoint ??= /ws:\/\/127\.0\.0\.1:\d+\/[^\s]+/.exec(stderr)?.[0];
    writeFileSync(path.join(artifacts, `run-${run}.stderr.log`), stderr);
  });
  child.stdout!.on("data", (data) => {
    writeFileSync(path.join(artifacts, `run-${run}.stdout.log`), String(data), {
      flag: "a",
    });
  });
  await until(() => endpoint, "main inspector");
  const socket = new WebSocket(endpoint!);
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener(
      "error",
      () => reject(Error("Inspector connection failed")),
      { once: true },
    );
  });
  inspector = new Inspector(socket);
  await inspector.call("Runtime.enable");
  await inspector.call("Debugger.enable");
  await inspector.call("Runtime.runIfWaitingForDebugger");
  await until(() => inspector!.paused, "paused main entry");
  // The first --inspect-brk stop belongs to Electron's internal loader. Its lazy
  // BrowserWindow modules are not ready yet; isolate at the compiled app invocation.
  await inspector.call("Debugger.setBreakpointByUrl", {
    urlRegex: mainChunk.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$",
    lineNumber: startupLine,
  });
  inspector.paused = false;
  await inspector.call("Debugger.resume");
  await until(() => inspector!.paused, "compiled application entry breakpoint");
  const injected = await inspector.call("Debugger.evaluateOnCallFrame", {
    callFrameId: inspector.callFrameId,
    expression: `(()=>{${bootstrap}})()`,
    returnByValue: true,
  });
  if (injected.exceptionDetails)
    throw Error(
      injected.exceptionDetails.exception?.description ??
        injected.exceptionDetails.text,
    );
  const isolation = JSON.parse(injected.result.value);
  assert.equal(isolation.userData, profile);
  assert.equal(isolation.isPackaged, true);
  assert.equal(isolation.version, expectedVersion);
  report.runtime = isolation;
  await inspector.call("Debugger.resume");
  inspector.paused = false;
  await until(
    async () =>
      (await windows()).some((window: { url: string }) =>
        window.url.startsWith("hightex://"),
      ),
    "main app window",
    30000,
  );
  await until(
    () =>
      renderer(
        false,
        `Boolean(window.hightex&&window.editor&&document.body.innerText.includes('HighTex'))`,
      ),
    "actual preload and page",
    30000,
  );
}
const main = (body: string) => inspector!.evaluate(`(async()=>{${body}})()`);
const windows = () =>
  main(
    `return __smokeElectron.BrowserWindow.getAllWindows().map(w=>({id:w.id,url:w.webContents.getURL()}));`,
  );
const renderer = (editor: boolean, expression: string) =>
  main(
    `const w=__smokeElectron.BrowserWindow.getAllWindows().find(w=>${editor ? "w.webContents.getURL().includes('/document/')" : "!w.webContents.getURL().includes('/document/')"});if(!w)return null;return w.webContents.executeJavaScript(${JSON.stringify(expression)});`,
  );
const openDocument = () =>
  renderer(
    false,
    `editor.open(${JSON.stringify(documentId)},${JSON.stringify(source)})`,
  );
const readyEditor = async () => {
  await until(
    () =>
      renderer(
        true,
        `Boolean(document.querySelector('.tiptap[contenteditable="true"]')?.textContent.includes('Candidate'))`,
      ),
    "editable packaged document",
    30000,
  );
  await until(
    () =>
      main(
        `const w=__smokeElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/document/'));return !!w&&__smoke.ready.some(item=>item.sender===w.webContents.id);`,
      ),
    "archive tracking acknowledgement",
  );
  trace(
    "editor activation " +
      JSON.stringify(
        await main(
          `const w=__smokeElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/document/'));const before={visible:w.isVisible(),focused:w.isFocused(),minimized:w.isMinimized()};__smokeElectron.app.focus({steal:true});w.show();w.focus();return{before,after:{visible:w.isVisible(),focused:w.isFocused()}};`,
        ),
      ),
  );
  await renderer(
    true,
    `(()=>{const skip=Array.from(document.querySelectorAll('button')).find(button=>button.textContent.trim()==='Skip guide');if(skip)skip.click();return true})()`,
  );
  await until(
    () =>
      renderer(
        true,
        `!document.querySelector('[role="dialog"]')&&!document.body.innerText.includes('Make yourself at home')`,
      ),
    "guide dismissed",
  );
};
const stored = () =>
  renderer(
    true,
    `(async()=>{const names=await indexedDB.databases();if(!names.some(db=>db.name==='HighTexDB'))throw Error('Expected application database missing');const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('HighTexDB');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});try{const read=store=>new Promise((resolve,reject)=>{const request=db.transaction(store).objectStore(store).getAll();request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});return{documents:await read('documents'),chapters:await read('chapters')}}finally{db.close()}})()`,
  );
const typeAtEnd = async (text: string) => {
  await renderer(
    true,
    `(()=>{const root=document.querySelector('.tiptap[contenteditable="true"]'),p=Array.from(root.querySelectorAll('p')).find(p=>p.textContent.includes('Candidate original'));const range=document.createRange();range.selectNodeContents(p);range.collapse(false);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);root.focus();return true})()`,
  );
  await main(
    `const w=__smokeElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/document/'));await w.webContents.insertText(${JSON.stringify(text)});return true;`,
  );
};
const screenshot = (name: string) =>
  main(
    `const w=__smokeElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/document/'));__smokeRequire('node:fs').writeFileSync(${JSON.stringify(path.join(artifacts, name))},(await w.webContents.capturePage()).toPNG());return true;`,
  );
async function stop() {
  if (inspector && child?.exitCode === null) {
    if (inspector.paused) child.kill("SIGKILL");
    else
      await main(
        `__smokeElectron.BrowserWindow.getAllWindows().forEach(w=>w.destroy());__smokeElectron.app.quit();return true;`,
      ).catch(() => {});
    inspector.close();
  }
  if (child) {
    const process = child;
    await until(
      () => process.exitCode !== null || process.signalCode !== null,
      "candidate quit",
    ).catch(() => {
      process.kill("SIGKILL");
    });
  }
  inspector = undefined;
  child = undefined;
}
try {
  await launch(1);
  const firstPaths = await main(
    `return {userData:__smokeElectron.app.getPath('userData'),sessionData:__smokeElectron.app.getPath('sessionData')};`,
  );
  assert.ok(firstPaths.userData.startsWith(profile));
  assert.equal(firstPaths.sessionData, profile);
  const loadedCategories = await renderer(false, "hightex.categories()");
  assert.ok(loadedCategories.length);
  check(
    "Actual packaged startup and preload succeed with a fresh temporary workspace and bundled offline categories; normal user data is not opened",
  );
  await openDocument();
  await readyEditor();
  if (values.diagnose) {
    await renderer(
      true,
      `(()=>{window.__smokeFrames=0;const frame=()=>{window.__smokeFrames++;window.__smokeFrame=requestAnimationFrame(frame)};window.__smokeFrame=requestAnimationFrame(frame);return true})()`,
    );
    const samples = [];
    for (let index = 0; index < 5; index++) {
      samples.push(
        await renderer(
          true,
          `(()=>{const root=document.querySelector('.tiptap[contenteditable="true"]'),editor=root?.editor,plugin=editor?.state.plugins.find(plugin=>plugin.key.startsWith('editorPagination')),state=plugin?.getState(editor.state);return {time:performance.now(),frames:window.__smokeFrames,visibility:document.visibilityState,focus:document.hasFocus(),fonts:document.fonts.status,editor:!!editor,pending:state?.pending,enabled:state?.enabled,error:state?.error,result:!!state?.result,numbering:state?.numbering,composition:root?.closest('[data-section-composition-pending]')?.getAttribute('data-section-composition-pending'),body:document.querySelector('[data-pagination-status]')?.textContent}})()`,
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await renderer(true, `cancelAnimationFrame(window.__smokeFrame)`);
    writeFileSync(
      path.join(artifacts, "readiness-diagnosis.json"),
      JSON.stringify(samples, null, 2),
    );
    report.runs.push(
      await main(
        `return {smoke:structuredClone(__smoke),windows:__smokeElectron.BrowserWindow.getAllWindows().map(w=>({focused:w.isFocused(),visible:w.isVisible(),throttling:w.webContents.getBackgroundThrottling()}))};`,
      ),
    );
    check(
      "Read-only packaged cold-editor readiness samples recorded; this diagnostic run does not assert export readiness or bypass layout",
    );
  } else if (values.pdf) {
    const before = JSON.stringify(await stored()),
      originalBytes = new Uint8Array(readFileSync(source));
    await until(
      () =>
        renderer(
          true,
          `Boolean(document.querySelector('[data-editor-pdf-export]')&&!document.querySelector('[data-editor-pdf-export]').disabled)`,
        ),
      "PDF export enabled",
      30000,
    );
    await renderer(
      true,
      `document.querySelector('[data-editor-pdf-export]').click()`,
    );
    await until(
      async () => {
        const status = await renderer(
          true,
          `({error:document.querySelector('[data-editor-pdf-error]')?.textContent,toast:document.querySelector('[data-sonner-toast][data-type="error"]')?.textContent,busy:!!document.querySelector('[data-document-compile-modal]')})`,
        );
        if (status?.error || status?.toast)
          throw Error("Packaged PDF export: " + (status.error || status.toast));
        return (
          !status?.busy &&
          readdirSync(files).some((name) => name.endsWith(".pdf"))
        );
      },
      "packaged whole-document PDF save",
      60000,
    );
    const pdfName = readdirSync(files).find((name) => name.endsWith(".pdf"));
    assert.ok(pdfName, "Native save dialog must return a PDF path");
    const pdfPath = path.join(files, pdfName),
      bytes = new Uint8Array(readFileSync(pdfPath));
    const pdf = await PDFDocument.load(bytes);
    assert.ok(pdf.getPageCount() > 0);
    const text = spawnSync("pdftotext", [pdfPath, "-"], {
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(text.status, 0);
    assert.ok(text.stdout.includes("Candidate original content."));
    writeFileSync(path.join(artifacts, "pdf-text.txt"), text.stdout);
    writeFileSync(
      path.join(artifacts, "pdf-summary.json"),
      JSON.stringify(
        {
          path: pdfPath,
          bytes: bytes.length,
          pages: pdf.getPageCount(),
          sizes: pdf.getPages().map((page) => page.getSize()),
        },
        null,
        2,
      ),
    );
    assert.equal(JSON.stringify(await stored()), before);
    assert.deepEqual(new Uint8Array(readFileSync(source)), originalBytes);
    report.runs.push(await main(`return structuredClone(__smoke);`));
    assert.deepEqual((report.runs[0] as { errors: unknown[] }).errors, []);
    const lifecycle = await renderer(
      true,
      `(()=>{const editor=document.querySelector('.tiptap')?.editor;return{editable:editor?.isEditable,paperControls:document.querySelectorAll('.page [data-editor-pdf-export],.page [data-editor-pdf-status]').length,exportButtons:document.querySelectorAll('[data-editor-pdf-export]').length}})()`,
    );
    assert.equal(lifecycle.editable, true);
    assert.equal(lifecycle.paperControls, 0);
    assert.equal(lifecycle.exportButtons, 1);
    writeFileSync(
      path.join(artifacts, "pdf-lifecycle.json"),
      JSON.stringify(lifecycle, null, 2),
    );
    await screenshot("packaged-pdf-saved.png");
    check(
      "Packaged whole-document export completes through native print and saves a readable PDF with selectable fixture text; stored source and original archive bytes remain unchanged",
    );
  } else {
    assert.ok((await renderer(true, "location.href")).includes(documentId));
    await typeAtEnd(" Saved smoke edit.");
    await until(
      () =>
        renderer(
          true,
          `document.querySelector('.tiptap')?.textContent.includes('Saved smoke edit.')`,
        ),
      "typed edit",
    );
    await renderer(
      true,
      `document.querySelector('[data-tour="editor-save"]').click()`,
    );
    await until(
      () => {
        const entries = unzipSync(new Uint8Array(readFileSync(source)));
        return Object.entries(entries).some(
          ([name, bytes]) =>
            name.startsWith("files/chapters/") &&
            strFromU8(bytes).includes("Saved smoke edit."),
        );
      },
      "external file save",
      20000,
    );
    await screenshot("packaged-saved-editor.png");
    check(
      "Packaged importer opens a fixture .hightex through real IPC; browser input edits it and the actual save action preserves the edit in the external archive",
    );
    await main(
      `const w=__smokeElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/document/'));w.close();return true;`,
    );
    await until(
      async () =>
        !(await windows()).some((window: { url: string }) =>
          window.url.includes("/document/"),
        ),
      "clean editor close",
    );
    await openDocument();
    await readyEditor();
    assert.equal(
      await renderer(
        true,
        `document.querySelector('.tiptap')?.textContent.includes('Saved smoke edit.')`,
      ),
      true,
    );
    report.runs.push(await main(`return structuredClone(__smoke);`));
    check(
      "The saved packaged editor closes through its real guard and reopens with the saved content",
    );
    await stop();
    await launch(2);
    await openDocument();
    await readyEditor();
    assert.equal(
      await renderer(
        true,
        `document.querySelector('.tiptap')?.textContent.includes('Saved smoke edit.')`,
      ),
      true,
    );
    await screenshot("packaged-process-reopen.png");
    check(
      "A second packaged process reopens the same temporary workspace and saved archive",
    );
    const beforeRecovery = await stored();
    assert.equal(
      beforeRecovery.documents.filter(
        (item: { recovery?: { sourceDocumentId: string } }) =>
          item.recovery?.sourceDocumentId === documentId,
      ).length,
      0,
    );
    await typeAtEnd(" Recovery-only edit.");
    await until(
      async () =>
        JSON.stringify((await stored()).chapters).includes(
          "Recovery-only edit.",
        ),
      "autosave before forced editor loss",
    );
    await main(
      `__smokeElectron.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/document/')).destroy();return true;`,
    );
    await openDocument();
    await readyEditor();
    const recovered = await stored(),
      branches = recovered.documents.filter(
        (item: { recovery?: { sourceDocumentId: string } }) =>
          item.recovery?.sourceDocumentId === documentId,
      );
    assert.equal(branches.length, 1);
    assert.equal(branches[0].parentId, documentId);
    assert.match(branches[0].branchName, /\d{4}-\d{2}-\d{2}.*\d{2}[.:]\d{2}/);
    assert.ok(
      recovered.chapters.some(
        (item: { id: string }) =>
          item.id.startsWith(branches[0].id + ".") &&
          JSON.stringify(item).includes("Recovery-only edit."),
      ),
    );
    assert.equal(
      await renderer(
        true,
        `document.querySelector('.tiptap')?.textContent.includes('Recovery-only edit.')`,
      ),
      false,
    );
    await screenshot("packaged-recovery.png");
    report.runs.push(await main(`return structuredClone(__smoke);`));
    const errors = (report.runs as { errors: unknown[] }[]).flatMap(
      (run) => run.errors,
    );
    assert.deepEqual(errors, []);
    check(
      "Autosaved changes after forced editor-window loss are preserved in one dated document branch, while the main reopens the saved source; no preload/crash/unhandled-rejection/error-box failures",
    );
  }
  report.complete = true;
  save();
  console.log("PASS packaged macOS smoke; artifacts:", artifacts);
} catch (error) {
  trace("failure " + (error instanceof Error ? error.stack : String(error)));
  if (inspector && !inspector.paused) {
    report.runs.push(
      await inspector
        .evaluate(
          `({smoke:__smoke,windows:__smokeElectron.BrowserWindow.getAllWindows().map(w=>({url:w.webContents.getURL(),loading:w.webContents.isLoading()}))})`,
        )
        .catch(() => ({ failure: "Could not capture main state" })),
    );
    await main(
      `await Promise.all(__smokeElectron.BrowserWindow.getAllWindows().map(async w=>__smokeRequire('node:fs').writeFileSync(${JSON.stringify(artifacts)}+'/failed-window-'+w.id+'.png',(await w.webContents.capturePage()).toPNG())));return true;`,
    ).catch(() => {});
    await screenshot("packaged-failed-editor.png").catch(() => {});
  }
  report.failure = error instanceof Error ? error.message : String(error);
  save();
  console.error(
    "FAIL packaged macOS smoke:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  await stop();
}
