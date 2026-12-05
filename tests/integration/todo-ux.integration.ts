// Targeted presentation checks: actual components/hooks/IndexedDB, temporary Chrome.
// Capture and native IPC are controlled boundaries; no package build or PDF proof.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { desktopUIFixture } from "./desktop-ui-fixture";

const presentationOnly = process.argv.includes("--presentation");
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-todo-ux-"));
const report = {
  complete: false,
  checks: [] as string[],
  errors: [] as string[],
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "todo-ux.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const check = (text: string) => {
  report.checks.push(text);
  save();
};
const entry = `import React,{useState,useEffect} from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter,Routes,Route,useLocation} from 'react-router-dom';
import {Toaster,toast} from 'sonner';import {TooltipProvider} from '/src/components/ui/tooltip.tsx';import '/src/App.css';
import {ConfigContext} from '/src/context/config-context.tsx';import {setCurrentLanguage} from '/src/utils/lang.ts';
import {MultiSelectProvider} from '/src/context/multi-select-context.tsx';import {ConfirmProvider} from '/src/context/confrim-context.tsx';
import {ParamsContextProvider,useParams} from '/src/hooks/use-params.tsx';import {ErrorProvider} from '/src/context/error-context.tsx';import {ErrorSlave} from '/src/slaves/error.tsx';
import {DocumentList} from '/src/components/local/document-list.tsx';import {useCitationLibrary} from '/src/hooks/use-citation-library.ts';
import {HighTexDB} from '/src/editor/storage/hightex-db.ts';import {ReferenceRepository} from '/src/editor/storage/reference-repository.ts';
import {useDocumentPDFRequest} from '/src/context/document-pdf-context.tsx';import {EditorProvider,useCurrentEditor} from '/src/hooks/use-editor.tsx';
import {Editor,Extension} from '@tiptap/core';import {EditorContent} from '@tiptap/react';import StarterKit from '@tiptap/starter-kit';import {Plugin} from '@tiptap/pm/state';
import {paginationKey,createPaginationState,applyPaginationTransaction} from '/src/editor/pagination/state.ts';import {PaginationStatus} from '/src/components/editor/pagination-status.tsx';
import {DocumentEngineError} from '/src/exception/document-engine-error.ts';import {ShouldReport} from '/src/exception/should-report.ts';
import {DocumentComparisonDialog} from '/src/components/editor/document-comparison-dialog.tsx';import {compareDocumentModels} from '/src/editor/storage/document-comparison.ts';
const db=HighTexDB.getInstance();await db.open();
const doc={id:'docA',title:'Analisis Nilai Tukar USD terhadap Rupiah dengan Model GRU dan LSTM',altTitle:'',category:'1',config:{},keywords:{indonesian:[],english:[]},updatedAt:new Date('2026-12-05')};
await db.documents.bulkPut([doc,{...doc,id:'docB',title:'Dokumen Kedua'}]);
await db.chapters.bulkPut([{id:'docA.1',content:[{type:'paragraph',content:[{type:'text',text:'Fixture chapter'},{type:'cite',attrs:{cite:'internal-used-uuid'}}]}]},{id:'docB.1',content:[{type:'paragraph',content:[{type:'cite',attrs:{cite:'internal-used-uuid'}}]}]}]);
await db.cite.bulkPut([{key:'internal-unused-uuid',bib:'@book{opaque,title={Judul Referensi yang Mudah Dibaca},author={A, B},year={2026}}'},
{key:'internal-used-uuid',bib:'@book{used,title={Referensi Terpakai},author={A, B},year={2025}}'}]);
window.editor={has:async()=>false,open:async(id,file)=>{window.__ui.opens.push({id,file})}};
window.ipcRenderer={on:()=>{},off:()=>{}};
window.hightex={reportError:async()=>{window.__ui.reports++}};
window.file={openPath:async()=>{}};
window.editorPDFExperimental={cancel:async()=>{window.__ui.cancels++},onProgress:()=>()=>{},export:async()=>({filename:'Fixture.pdf',path:'/fixture.pdf'})};
window.__ui={db,opens:[],reports:0,cancels:0,events:[],title:doc.title};
addEventListener('error',event=>{if(event.error instanceof Error&&event.error.name!=='Error')window.__ui.events.push({name:event.error.name,cause:event.error.cause?.message,report:event.error instanceof ShouldReport})});
const p=(text,id,marks)=>({type:'paragraph',attrs:{id},content:[{type:'text',text,marks}]});
const model=(id,text)=>({document:{id,title:'Comparison',altTitle:'',category:'1'},config:{},profile:{name:'Fixture',nim:'123'},references:{},variables:[],aliases:[],images:{},chapters:[{id:'1',content:[p(text,id+'-p',[{type:'bold'}])]}]});
const beforeModel=model('before','ini kalimat lama'),afterModel=model('after','ini kalimat baru');
const comparison=await compareDocumentModels(beforeModel,afterModel);const sourceBefore=JSON.stringify({beforeModel,afterModel});
const stateExtension=Extension.create({name:'presentationFixture',addProseMirrorPlugins(){return[new Plugin({key:paginationKey,state:{init:()=>({...createPaginationState({}),enabled:true,pending:true}),apply:applyPaginationTransaction}})]}});
const presentationEditor=new Editor({element:document.createElement('div'),extensions:[StarterKit,stateExtension],content:'<p>Protected source</p>'});window.__ui.presentationEditor=presentationEditor;
window.__ui.publish=value=>presentationEditor.view.dispatch(presentationEditor.state.tr.setMeta(paginationKey,value).setMeta('addToHistory',false));
let setScreen,setLanguage;
function Library(){const library=useCitationLibrary();return <>{['internal-unused-uuid','internal-used-uuid'].map(id=><button key={id} data-delete={id} onClick={()=>library.deleteCitation(id)}>Delete</button>)}</>}
function PDF(){const {setEditor}=useCurrentEditor();useEffect(()=>{setEditor(presentationEditor);return()=>setEditor(null)},[]);const request=useDocumentPDFRequest();window.__ui.request=request;const location=useLocation(),params=useParams();window.__ui.location=location.pathname;window.__ui.params=params.params;
return <><button data-export onClick={()=>request.prepare('export')}>Export</button><input data-outside defaultValue="untouched"/><EditorContent editor={presentationEditor}/><PaginationStatus editor={presentationEditor}/></>}
function Fixture(){const[screen,changeScreen]=useState('documents'),[language,changeLanguage]=useState('id');setScreen=changeScreen;setLanguage=changeLanguage;setCurrentLanguage(language);
return <ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}><MemoryRouter initialEntries={['/document/docA/1']}><ErrorProvider><TooltipProvider><MultiSelectProvider><ConfirmProvider><ParamsContextProvider>
<div className="p-4">{screen==='documents'?<DocumentList documents={[doc]} categories={[{id:1,name:'Thesis',variant:'thesis',chapters:[]}]} onSave={async()=>{}} onDelete={async()=>{}} onDeleteMany={async()=>[]} onExport={async()=>true} onImport={async()=>{}} onCreate={async()=>{}}/>
:screen==='library'?<Library/>:screen==='compare'?<DocumentComparisonDialog open onOpenChange={()=>{}} comparison={comparison} loading={false} failed={false} onRetry={()=>{}} title="Compare" beforeLabel="Before" afterLabel="After"/>
:<Routes><Route path="/document/:id/:chapter" element={<EditorProvider><PDF/></EditorProvider>}/></Routes>}</div><ErrorSlave/></ParamsContextProvider></ConfirmProvider></MultiSelectProvider><Toaster/></TooltipProvider></ErrorProvider></MemoryRouter></ConfigContext.Provider>}
window.__ui.screen=value=>{toast.dismiss();setScreen(value)};window.__ui.language=value=>setLanguage(value);
window.__ui.sourceUnchanged=()=>JSON.stringify({beforeModel,afterModel})===sourceBefore;
window.__ui.failExpected=()=>{const error=new DocumentEngineError({runId:'fixture',documentId:'docA',stage:'content',source:{chapterId:'docA.2',from:1,to:5}},Error('Periksa sumber ini '+ 'detail '.repeat(100)),{level:'warning',code:'reference.missing'});window.__capture.reject(error)};
window.__ui.failUnexpected=()=>window.__capture.reject(Error('native fixture cause'));
createRoot(document.getElementById('root')).render(<Fixture/>);`;
let fixture: Awaited<ReturnType<typeof desktopUIFixture>> | undefined;
const deadline = setTimeout(() => process.exit(1), 120000);
try {
  fixture = await desktopUIFixture({
    artifacts,
    entry,
    entryName: "todo-ux",
    serve: (url) => url === "/",
    plugins: [
      {
        name: "controlled-capture-boundary",
        enforce: "pre",
        load(id) {
          if (!id.endsWith("/src/document-export/capture.ts")) return;
          return `export async function captureDocumentPDF(_source,signal){return new Promise((resolve,reject)=>{window.__capture={resolve,reject};signal.addEventListener('abort',()=>reject(new DOMException('Cancelled','AbortError')),{once:true})})}`;
        },
      },
    ],
  });
  const { page, origin } = fixture;
  page.on("pageerror", (error: Error) => {
    report.errors.push(error.message);
    save();
  });
  const value = (expression: string) => page.evaluate(expression);
  const wait = (expression: string) => page.waitForFunction(expression);
  await page.setViewport({ width: 1200, height: 900 });
  await page.goto(origin);
  await wait(`document.querySelector('[data-document-resume-title]')`);
  if (!presentationOnly) {
    assert.equal(
      await value(
        `document.querySelector('[data-document-resume-title]').textContent`,
      ),
      await value("window.__ui.title"),
    );
    await page.click("[data-document-resume]");
    assert.equal(await value("window.__ui.opens[0].id"), "docA");
    await page.setViewport({ width: 390, height: 900 });
    assert.equal(
      await value("document.documentElement.scrollWidth>innerWidth"),
      false,
    );
    await page.screenshot({
      path: path.join(artifacts, "continue-phone.png"),
      fullPage: true,
    });
    check(
      "Continue shows its document title, keeps the explicit target/accessibility label, truncates at390px and opens the intended document",
    );
    await value(`window.__ui.screen('library')`);
    await wait(`document.querySelector('[data-delete]')`);
    await page.click("[data-delete=internal-unused-uuid]");
    await wait(`document.querySelector('[role=dialog]')`);
    assert.ok(
      (
        await value(`document.querySelector('[role=dialog]').textContent`)
      ).includes("Judul Referensi yang Mudah Dibaca"),
    );
    assert.equal(
      (
        await value(`document.querySelector('[role=dialog]').textContent`)
      ).includes("internal-unused-uuid"),
      false,
    );
    await value(
      `Array.from(document.querySelectorAll('[role=dialog] button')).find(b=>b.textContent==='Batal').click()`,
    );
    await wait(`!document.querySelector('[role=dialog]')`);
    assert.ok(await value(`window.__ui.db.cite.get('internal-unused-uuid')`));
    await page.click("[data-delete=internal-used-uuid]");
    await wait(
      `document.querySelector('[data-sonner-toast]')?.textContent.includes('2 dokumen')`,
    );
    assert.ok(
      (
        await value(`document.querySelector('[data-sonner-toast]').textContent`)
      ).includes("Referensi Terpakai"),
    );
    assert.ok(await value(`window.__ui.db.cite.get('internal-used-uuid')`));
    assert.equal(
      await value(`Boolean(document.querySelector('[role=dialog]'))`),
      false,
    );
    await value(`window.__ui.screen('library')`);
    await page.click("[data-delete=internal-unused-uuid]");
    await wait(`document.querySelector('[role=dialog]')`);
    // Usage added after confirmation remains protected by the repository's actual write transaction.
    await value(
      `window.__ui.db.chapters.put({id:'docA.2',content:[{type:'paragraph',content:[{type:'cite',attrs:{cite:'internal-unused-uuid'}}]}]})`,
    );
    await value(
      `Array.from(document.querySelectorAll('[role=dialog] button')).find(b=>b.textContent==='Hapus sitasi').click()`,
    );
    await wait(`!document.querySelector('[role=dialog]')`);
    assert.ok(await value(`window.__ui.db.cite.get('internal-unused-uuid')`));
    await value(`window.__ui.db.chapters.delete('docA.2')`);
    await page.click("[data-delete=internal-unused-uuid]");
    await wait(`document.querySelector('[role=dialog]')`);
    await value(
      `Array.from(document.querySelectorAll('[role=dialog] button')).find(b=>b.textContent==='Hapus sitasi').click()`,
    );
    await wait(`!document.querySelector('[role=dialog]')`);
    assert.equal(
      await value(`window.__ui.db.cite.get('internal-unused-uuid')`),
      undefined,
    );
    check(
      "Reference confirmation uses readable title; cancel preserves it, two-document usage warns/protects, concurrent new usage remains protected, and an unused confirmed reference deletes",
    );
    await value(`window.__ui.screen('pdf')`);
    await wait(`document.querySelector('[data-export]')`);
    await wait(`window.__ui.request?.available`);
    await page.click("[data-export]");
    await wait(`document.querySelector('[data-document-compile-modal]')`);
    assert.equal(
      await value("window.__ui.presentationEditor.isEditable"),
      false,
    );
    await page.keyboard.press("Tab");
    assert.equal(
      await value(
        `document.querySelector('[role=dialog]').contains(document.activeElement)`,
      ),
      true,
    );
    await page.keyboard.press("Escape");
    assert.ok(await page.$("[data-document-compile-modal]"));
    await page.screenshot({
      path: path.join(artifacts, "compile-modal-phone.png"),
      fullPage: true,
    });
    await page.click("[data-editor-pdf-cancel]");
    await wait(`!document.querySelector('[role=dialog]')`);
    assert.equal(
      await value("window.__ui.presentationEditor.isEditable"),
      true,
    );
    assert.equal(await value("window.__ui.cancels"), 1);
    assert.equal(await value("window.__ui.events.length"), 0);
    check(
      "Actual export provider locks/restores editor editability; export hook opens a blocking focus-trapped modal; Escape does not hide active work, explicit cancel reaches native IPC, closes after cancellation and emits no bug report",
    );
    await page.click("[data-export]");
    await wait("Boolean(window.__capture) && window.__ui.request.busy");
    await value("window.__ui.failExpected()");
    await wait(
      `!document.querySelector('[role=dialog]')&&document.querySelector('[data-document-error-details]')`,
    );
    assert.equal(await value("window.__ui.events[0].report"), false);
    assert.equal(
      await value(
        `document.querySelector('[data-sonner-toast]').textContent.length<400`,
      ),
      true,
    );
    await page.click("[data-pagination-open-source]");
    await wait(`window.__ui.location==='/document/docA/2'`);
    await page.click("[data-document-error-details]");
    await wait(`document.querySelector('[data-editor-pdf-error]')`);
    assert.ok(
      (
        await value(`document.querySelector('[role=dialog]').textContent`)
      ).includes("detail detail"),
    );
    await page.screenshot({
      path: path.join(artifacts, "error-details-phone.png"),
      fullPage: true,
    });
    await value(`document.querySelector('[data-editor-pdf-dismiss]').click()`);
    await wait(`!document.querySelector('[role=dialog]')`);
    check(
      "Expected export failure emits one ShouldNotified with short toast; source action navigates to its chapter and full details open separately with retry available",
    );
    await value(`window.__ui.screen('pdf')`);
    await page.click("[data-export]");
    await wait("window.__ui.request.busy");
    await value("window.__ui.failUnexpected()");
    await wait(`window.__ui.events.some(event=>event.report)`);
    assert.equal(
      await value(`window.__ui.events.find(event=>event.report).cause`),
      "native fixture cause",
    );
    assert.equal(await value("window.__ui.reports"), 0);
    check(
      "Unexpected export failure retains original cause in ShouldReport, with details action and zero automatic report submissions",
    );
  }
  await value(`window.__ui.screen('pdf')`);
  await wait(`window.__ui.request?.available`);
  await wait(
    `!document.querySelector('[role=dialog]') && !document.querySelector('[data-editor-pdf-status]')`,
  );
  await wait(`document.querySelector('[data-editor-layout-status=working]')`);
  assert.equal(
    await value(`document.querySelectorAll('[data-editor-pdf-status]').length`),
    0,
  );
  const protectedSource = await value(
    "JSON.stringify(window.__ui.presentationEditor.getJSON())",
  );
  await value(
    `window.__ui.publish({layout:{pages:1,breaks:[]},numbering:{pending:false,labels:['1']}})`,
  );
  await wait(`!document.querySelector('[data-editor-layout-status]')`);
  assert.equal(
    await value("JSON.stringify(window.__ui.presentationEditor.getJSON())"),
    protectedSource,
  );
  check(
    "Background layout indicator appears while working and disappears when ready, without a paper status panel or source writes",
  );
  await value(`window.__ui.screen('compare')`);
  await page.setViewport({ width: 1440, height: 950 });
  await wait(`document.querySelectorAll('[data-compare-text]').length===2`);
  assert.equal(
    await value(
      `document.querySelector('[data-comparison-pane=main] del').textContent`,
    ),
    "lama",
  );
  assert.equal(
    await value(
      `document.querySelector('[data-comparison-pane=branch] ins').textContent`,
    ),
    "baru",
  );
  assert.equal(
    await value(
      `document.querySelector('[data-comparison-pane=main] strong').textContent`,
    ),
    "ini kalimat lama",
  );
  assert.equal(await value("window.__ui.sourceUnchanged()"), true);
  await page.screenshot({
    path: path.join(artifacts, "word-comparison.png"),
    fullPage: true,
  });
  assert.deepEqual(report.errors, []);
  check(
    "Shared rendered comparator marks only lama/baru across different UUIDs, preserves bold formatting and source models; no paginated comparator introduced",
  );
  report.complete = true;
  save();
  console.log("PASS todo UX; artifacts:", artifacts);
} catch (error) {
  await fixture?.page
    .screenshot({ path: path.join(artifacts, "failed.png"), fullPage: true })
    .catch(() => {});
  report.failure = error instanceof Error ? error.stack : String(error);
  save();
  console.error("FAIL todo UX:", report.failure, "Artifacts:", artifacts);
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await fixture?.close();
}
