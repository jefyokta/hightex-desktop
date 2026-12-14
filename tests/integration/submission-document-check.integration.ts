// Actual StudentSubmission + optional check, real worker/scanner/archive/IndexedDB.
// Academic and submission transport uses scoped fixtures; no app build or upload.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { desktopUIFixture } from "./desktop-ui-fixture";

const { values } = parseArgs({
  options: {
    "chrome-path": { type: "string" },
    "server-dir": { type: "string" },
    extended: { type: "boolean" },
    resources: { type: "boolean" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/submission-document-check.integration.ts [--extended | --resources] [--chrome-path <executable>] [--server-dir <checkout>]\nActual student submission/check with real scanner worker, IndexedDB and archives; fixture IPC, no upload or build. --extended selects resource/revision/navigation cases; --resources selects image decoding, links, font loading and resource cancellation.",
  );
  process.exit(0);
}
if (values.extended && values.resources)
  throw Error("Select one scenario mode");
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-submission-check-"));
const report = {
  complete: false,
  steps: [] as string[],
  errors: [] as string[],
  lastWait: undefined as string | undefined,
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "submission-document-check.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
const session = {
  accountId: "12",
  serverUrl: "https://fixture.test/api/",
  sessionId: "cloud-session",
};
let academicMode: "normal" | "fail" | "held" | "missing" = "normal",
  academicReads = 0;
const held: (() => void)[] = [],
  writes: string[] = [];
let revisionsFail = false;
const entry = `import React,{useState}from'react';import{createRoot}from'react-dom/client';import{BrowserRouter}from'react-router-dom';import'/src/App.css';
import{StudentSubmission}from'/src/components/submission/student-submission.tsx';import{ConfigContext}from'/src/context/config-context.tsx';import{HighTexDB}from'/src/editor/storage/hightex-db.ts';
import{emptyAuthorProfile}from'/src/utils/document-profile.ts';import{setCurrentLanguage}from'/src/utils/lang.ts';
const db=HighTexDB.getInstance();await db.open();
await db.documents.put({id:'local',title:'Thesis',altTitle:'',category:'1',config:{},keywords:{indonesian:[],english:[]},updatedAt:new Date('2026-12-04')});
const put=async text=>db.chapters.put({id:'local.1',content:[{type:'paragraph',attrs:{id:'source-paragraph'},content:[{type:'text',text}]}]});await put('Ini adalah kalimat,tanpa spasi.');
${values.extended ? "await db.chapters.update('local.1',{content:[{type:'paragraph',attrs:{id:'source-paragraph'},content:[{type:'text',text:'Ini adalah kalimat,tanpa spasi.'},{type:'cite',attrs:{cite:'missing'}}]},{type:'image',attrs:{id:'missing-picture',src:'missing',width:200}}]});" : ""}
const original=JSON.stringify({documents:await db.documents.toArray(),chapters:await db.chapters.toArray()});const worker=window.Worker;let failWorker=false,setLanguage;
window.Worker=class extends worker{constructor(url,options){if(failWorker)throw Error('Fixture worker construction failure');super(url,options)}};
const opened=[],listeners=new Set();window.__check={opened,change:put,fillSection:()=>db.chapters.put({id:'local.2',content:[{type:'paragraph',attrs:{id:'section-two'},content:[{type:'text',text:'Metode sudah ditulis.'}]}]}),workerFailure:value=>{failWorker=value},language:value=>setLanguage(value),
 unchanged:async()=>JSON.stringify({documents:await db.documents.toArray(),chapters:await db.chapters.toArray()})===original,sessionChange:()=>{for(const listener of listeners)listener()}};
const session={accountId:'12',serverUrl:'https://fixture.test/api/',sessionId:'cloud-session'},review={...session,sessionId:'review-session'};
window.session={onChange:listener=>{listeners.add(listener);return()=>listeners.delete(listener)}};window.profile={get:async()=>({...emptyAuthorProfile(),name:'Student',nim:'001',isCloud:false}),picture:async()=>false};
window.editor={has:async()=>false,open:async(id,file,targetRoute)=>opened.push(${values.extended || values.resources ? "{id,file,targetRoute}" : "id"})};
const historyItems=${values.extended ? "['8','10'].map(id=>({id,recipientId:'24',recipientName:'Advisor A',recipientRoles:{},documentId:'server-doc',ownerId:'12',title:'Thesis',studentName:'Student',status:'reviewed',createdAt:null,reviewedAt:null,snapshotPurgedAt:id==='8'?'2026-12-01':null}))" : "[]"};
window.hightex={categories:async()=>[{id:1,name:'Thesis',variant:'thesis',chapters:[{chapter:'1',title:'Introduction'}${values.extended ? ",{chapter:'2',title:'Methods'}" : ""}]}],onCategoriesChanged:()=>()=>{},
 cloud:{context:async()=>session,list:async()=>({commits:[{id:1,document_id:'server-doc',type:'current',sha256:'base'}]}),binding:async()=>({...session,localDocumentId:'local',serverDocumentId:'server-doc',baseSha256:'base'}),
 academic:{load:input=>window.fixtureAcademic(input)}},submission:{context:async()=>({ok:true,data:review}),history:async()=>({ok:true,data:{session:review,documentId:'server-doc',ownerId:'12',items:historyItems}}),revisions:{list:input=>window.fixtureRevisions(input)},
 recipients:async()=>({ok:true,data:{session:review,items:[{id:'24',name:'Advisor A',roles:{}},{id:'25',name:'Advisor B',roles:{}}]}}),
 workflow:{pending:async()=>null,prepare:()=>window.unexpectedWrite('prepare'),submit:()=>window.unexpectedWrite('submit')}}};
function App(){const[language,change]=useState('id');setLanguage=change;setCurrentLanguage(language);return<ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}><BrowserRouter><div className="workspace p-4 max-w-3xl"><StudentSubmission onUpdated={()=>{}}/></div></BrowserRouter></ConfigContext.Provider>}
createRoot(document.getElementById('root')).render(<App/>);`;
const resourceEntry = `
const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;canvas.getContext('2d').fillRect(0,0,2,2);
const valid=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp'));
await db.images.bulkPut([{id:'valid',documentId:'local',blob:valid,createdAt:1},{id:'corrupt',documentId:'local',blob:new Blob(['unreadable image'],{type:'image/webp'}),createdAt:1}]);
const resourceNodes=[{type:'paragraph',attrs:{id:'source-paragraph'},content:[
  {type:'text',text:'Invalid URL',marks:[{type:'link',attrs:{href:'javascript:alert(1)'}}]},
  {type:'text',text:'Missing target',marks:[{type:'link',attrs:{href:'#missing'}}]},
  {type:'text',text:'Valid target',marks:[{type:'link',attrs:{href:'#source-paragraph'}}]}
]},{type:'image',attrs:{src:'valid',id:'good-picture',width:200}},
{type:'image',attrs:{src:'corrupt',id:'corrupt-picture',width:200}},
{type:'image',attrs:{src:'data:image/png;base64,YmFk',id:'inline-corrupt',width:200}}];
await db.chapters.update('local.1',{content:resourceNodes});
const resourceState=async()=>JSON.stringify({documents:await db.documents.toArray(),chapters:await db.chapters.toArray(),images:await Promise.all((await db.images.toArray()).map(async({id,blob,documentId,createdAt})=>({id,documentId,createdAt,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))})))});
const resourceOriginal=await resourceState();
let holdImages=false;const pendingImages=[],urls=new Set(),createURL=URL.createObjectURL.bind(URL),revokeURL=URL.revokeObjectURL.bind(URL),decode=HTMLImageElement.prototype.decode;
URL.createObjectURL=value=>{const url=createURL(value);urls.add(url);return url};URL.revokeObjectURL=url=>{urls.delete(url);revokeURL(url)};
HTMLImageElement.prototype.decode=function(){if(holdImages&&this.hasAttribute('data-image-id')&&this.src.startsWith('blob:'))return new Promise((resolve,reject)=>pendingImages.push(()=>decode.call(this).then(resolve,reject)));return decode.call(this)};
let failedFace,faceStyle;
window.__resources={unchanged:async()=>(await resourceState())===resourceOriginal,urls:()=>urls.size,
  badFont:()=>{failedFace=new FontFace('HighTex Resource Fixture','url(data:font/woff2;base64,YmFk)');document.fonts.add(failedFace);faceStyle=document.createElement('style');faceStyle.textContent='.page .tiptap {font-family:"HighTex Resource Fixture"}';document.head.append(faceStyle)},
  fix:async()=>{document.fonts.delete(failedFace);faceStyle.remove();await db.chapters.update('local.1',{content:[{type:'paragraph',attrs:{id:'source-paragraph'},content:[{type:'text',text:'Kalimat benar.'}]},{type:'image',attrs:{src:'valid',id:'good-picture',width:200}}]})},
  hold:()=>{holdImages=true},pending:()=>pendingImages.length,release:()=>{holdImages=false;pendingImages.splice(0).forEach(resolve=>resolve())}};
`;
let host: Awaited<ReturnType<typeof desktopUIFixture>> | undefined,
  screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => process.exit(1), 90000);
try {
  host = await desktopUIFixture({
    artifacts,
    entry: values.resources ? entry + resourceEntry : entry,
    entryName: "submission-document-check",
    serverDir: values["server-dir"],
    chromePath: values["chrome-path"],
    serve: (url) => url === "/",
  });
  const page = host.page;
  await page.setViewport({ width: 1050, height: 1000 });
  screenshot = () =>
    page.screenshot({
      path: path.join(artifacts, "failed.png"),
      fullPage: true,
    });
  page.on("pageerror", (error: Error) => {
    report.errors.push(error.message);
    save();
  });
  await page.exposeFunction(
    "fixtureAcademic",
    async (input: { sessionId: string; serverDocumentId: string }) => {
      academicReads++;
      assert.equal(input.sessionId, session.sessionId);
      assert.equal(input.serverDocumentId, "server-doc");
      if (academicMode === "held")
        await new Promise<void>((resolve) => held.push(resolve));
      if (academicMode === "fail") throw Error("Fixture academic read failed");
      return {
        session,
        serverDocumentId: "server-doc",
        author: {
          name: academicMode === "missing" ? "" : "Student",
          nim: academicMode === "missing" ? "" : "001",
          advisorName: "Advisor",
          advisorNip: "002",
        },
        committee: {
          kaprodi: { name: "Head", nip: "003" },
          dekan: { name: "Dean", nip: "004" },
        },
      };
    },
  );
  await page.exposeFunction("unexpectedWrite", (kind: string) => {
    writes.push(kind);
    throw Error("No write allowed in document-check fixture");
  });
  await page.exposeFunction(
    "fixtureRevisions",
    async (input: {
      sessionId: string;
      documentId: string;
      submissionId: string;
    }) => {
      assert.equal(input.sessionId, "review-session");
      assert.equal(input.documentId, "server-doc");
      if (revisionsFail)
        return { ok: false, error: { code: "request_failed" } };
      return {
        ok: true,
        data: {
          session: { ...session, sessionId: "review-session" },
          documentId: "server-doc",
          submissionId: input.submissionId,
          recipientId: "24",
          canManage: false,
          canProgress: true,
          items:
            input.submissionId === "8"
              ? [
                  {
                    id: "old-open",
                    submissionId: "8",
                    reviewerId: "24",
                    instruction: "Complete the old revision",
                    status: "open",
                    version: 1,
                    createdAt: null,
                    events: [],
                    anchor: {
                      snapshotSha256: "a".repeat(64),
                      chapterId: "1",
                      path: [0],
                      quote: "Original submitted source",
                    },
                  },
                ]
              : [],
        },
      };
    },
  );
  const evaluate = (expression: string) => page.evaluate(expression);
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  const choose = async (name: string) => {
    if (!(await page.$("#submission-recipient"))) {
      await page.click("[data-submission-setup-open]");
      await page.waitForSelector("#submission-recipient");
    }
    await page.click("#submission-recipient");
    await page.waitForSelector("[role=option]");
    await page.evaluate(
      (name: string) =>
        Array.from(document.querySelectorAll<HTMLElement>("[role=option]"))
          .find((item) => item.textContent === name)!
          .click(),
      name,
    );
    await page.click("[data-submission-setup-done]");
    await wait(`document.querySelector('[data-submission-setup]')===null`);
  };
  const status = (value: string) =>
    wait(
      `document.querySelector('[data-submission-document-check]')?.dataset.status==='${value}'`,
    );
  const click = () => page.click("[data-submission-check-action]");
  await page.goto(host.origin);
  await wait(`document.querySelector('[data-submission-setup-open]')`);
  await choose("Advisor A");
  await status("idle");
  if (values.resources) {
    await wait("window.__resources");
    await evaluate("window.__resources.badFont()");
    await click();
    await status("findings");
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-document-check] button')).find(button=>button.textContent==='Lihat temuan').click()`,
    );
    const messages: string[] = await page.$$eval(
      "[data-submission-finding]",
      (buttons: HTMLElement[]) =>
        buttons.map((button) => button.textContent ?? ""),
    );
    assert.equal(
      messages.filter((text) => text.includes("Gambar tidak tersedia")).length,
      2,
    );
    assert.equal(
      messages.filter((text) => text.includes("Tautan tidak valid")).length,
      2,
    );
    assert.ok(messages.some((text) => text.includes("Font untuk bagian ini")));
    assert.equal(await evaluate("window.__resources.unchanged()"), true);
    assert.equal(await evaluate("window.__resources.urls()"), 0);
    assert.equal(
      await page.$$eval(
        "[data-submission-resource-inspection]",
        (hosts: Element[]) => hosts.length,
      ),
      0,
    );
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-finding]')).find(button=>button.textContent.includes('Gambar tidak tersedia')).click()`,
    );
    const opened = await evaluate("window.__check.opened[0]");
    const finding = JSON.parse(
      new URL(opened.targetRoute, "https://fixture.test").searchParams
        .get("diagnostic")!
        .slice("scanner:diagnostic:".length),
    );
    assert.equal(opened.id, "local");
    assert.deepEqual(finding.path, [3]);
    assert.match(finding.chapterRevision, /^[a-f0-9]{64}$/);
    await page.setViewport({ width: 390, height: 1000 });
    await wait("innerWidth===390");
    assert.equal(
      await evaluate("document.documentElement.scrollWidth>innerWidth"),
      false,
    );
    await page.screenshot({
      path: path.join(artifacts, "submission-resources-id.png"),
      fullPage: true,
    });
    step(
      "Actual shared readonly view decodes valid bytes and reports only the corrupt stored/inline images, invalid/internal-missing links and a native FontFace load failure; exact source target, unchanged archive data and resource cleanup pass at 390px",
    );
    await evaluate("window.__resources.fix()");
    await status("stale");
    await evaluate(`window.__check.language('en')`);
    await click();
    await status("clear");
    assert.equal(await evaluate("window.__resources.urls()"), 0);
    assert.equal(
      await page.$$eval(
        "[data-submission-resource-inspection]",
        (hosts: Element[]) => hosts.length,
      ),
      0,
    );
    await page.screenshot({
      path: path.join(artifacts, "submission-resources-clear-en.png"),
      fullPage: true,
    });
    step(
      "Explicit fixture repairs and another check clear the resource findings; source inspection hosts and owned image URLs are fully released",
    );
    await evaluate("window.__resources.hold()");
    await click();
    await wait("window.__resources.pending()>0");
    await click();
    await status("cancelled");
    await wait(
      `document.querySelectorAll('[data-submission-resource-inspection]').length===0 && window.__resources.urls()===0`,
    );
    await evaluate("window.__resources.release()");
    await status("cancelled");
    assert.deepEqual(writes, []);
    assert.deepEqual(report.errors, []);
    step(
      "Cancellation during an actual pending image decode removes the inspection view and URLs promptly, ignores late completion and never prepares/uploads/submits",
    );
  } else if (values.extended) {
    await click();
    await status("findings");
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-document-check] button')).find(button=>button.textContent==='Lihat temuan').click()`,
    );
    await wait(`document.querySelector('[data-submission-revision-work]')`);
    assert.equal(
      await page.$eval(
        "[data-submission-revision-work]",
        (link: HTMLAnchorElement) => link.getAttribute("href"),
      ),
      "/dashboard/submissions/server-doc/8?panel=revisions",
    );
    assert.equal(await evaluate("window.__check.unchanged()"), true);
    assert.equal(
      await evaluate(
        `document.querySelector('[data-submission-document-check]').textContent.includes('Methods')`,
      ),
      true,
    );
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-finding]')).find(button=>button.textContent.includes('Gambar tidak tersedia')).click()`,
    );
    const target = await evaluate("window.__check.opened[0]");
    assert.equal(target.id, "local");
    const diagnostic = JSON.parse(
      new URL(target.targetRoute, "https://fixture.test").searchParams
        .get("diagnostic")!
        .slice("scanner:diagnostic:".length),
    );
    assert.equal(diagnostic.nodeId, "missing-picture");
    assert.match(diagnostic.chapterRevision, /^[a-f0-9]{64}$/);
    assert.ok(await page.$("[data-submission-finding]"));
    step(
      "Actual optional check shows missing resource and empty configured section alongside open work from an older purged submission; the revision link preserves its original snapshot and finding IPC contains a scoped checked-chapter target",
    );
    await evaluate(`window.__check.language('en')`);
    await page.setViewport({ width: 390, height: 1000 });
    assert.equal(
      await evaluate("document.documentElement.scrollWidth>innerWidth"),
      false,
    );
    await page.screenshot({
      path: path.join(artifacts, "submission-findings-phone-en.png"),
      fullPage: true,
    });
    await evaluate(
      `window.__check.change('Kalimat benar.');window.__check.fillSection()`,
    );
    await status("stale");
    revisionsFail = true;
    await click();
    await status("partial");
    assert.equal(
      await evaluate(
        `document.querySelector('[data-submission-document-check]').textContent.includes('This check found no issues.')`,
      ),
      false,
    );
    assert.equal(await page.$("[data-submission-revision-work]"), null);
    step(
      "ID/EN390px findings fit; failed revision reads produce an explicitly partial result and never claim no work remains",
    );
    revisionsFail = false;
    await click();
    await status("findings");
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-document-check] button')).find(button=>button.textContent==='View findings').click()`,
    );
    await wait(`document.querySelector('[data-submission-revision-work]')`);
    assert.deepEqual(writes, []);
    assert.deepEqual(report.errors, []);
    step(
      "Retry restores revision work while resolved local resource/section issues disappear; no prepare, upload, submit or source repair runs",
    );
  } else {
    assert.equal(academicReads, 0);
    await click();
    await status("findings");
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-document-check] button')).find(button=>button.textContent==='Lihat temuan').click()`,
    );
    await wait(
      `document.querySelector('[data-submission-document-check]')?.textContent.includes('Introduction')`,
    );
    assert.equal(await evaluate("window.__check.unchanged()"), true);
    assert.equal(academicReads, 1);
    assert.deepEqual(writes, []);
    assert.equal(
      await evaluate(
        `Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Simpan dan ajukan review').disabled`,
      ),
      false,
    );
    await page.screenshot({
      path: path.join(artifacts, "submission-check-id.png"),
      fullPage: true,
    });
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-document-check] button')).find(button=>button.textContent==='Buka editor untuk memperbaiki').click()`,
    );
    assert.deepEqual(await evaluate("window.__check.opened"), ["local"]);
    step(
      "Actual StudentSubmission runs no automatic check; explicit action uses real archive/scanner worker, displays findings with a chapter, keeps source unchanged and leaves existing submission eligibility intact",
    );
    await evaluate(`window.__check.change('Kalimat benar.')`);
    await status("stale");
    await click();
    await status("clear");
    await evaluate(`window.__check.language('en')`);
    await page.setViewport({ width: 390, height: 950 });
    await wait(
      `document.querySelector('[data-submission-document-check]')?.textContent.includes('This check found no issues.')`,
    );
    assert.equal(
      await evaluate("document.documentElement.scrollWidth>innerWidth"),
      false,
    );
    await page.screenshot({
      path: path.join(artifacts, "submission-check-phone-en.png"),
      fullPage: true,
    });
    await choose("Advisor B");
    await status("idle");
    assert.equal(academicReads, 2);
    step(
      "Source edits make completed results stale; rechecking can clear findings, ID/EN390px fit passes and changing recipient resets the optional snapshot result",
    );
    academicMode = "fail";
    await click();
    await status("failed");
    assert.equal(
      await evaluate(
        `document.querySelector('[data-submission-document-check]').textContent.includes('This check found no issues.')`,
      ),
      false,
    );
    academicMode = "normal";
    await evaluate("window.__check.workerFailure(true)");
    await click();
    await status("failed");
    await evaluate("window.__check.workerFailure(false)");
    academicMode = "held";
    await click();
    for (let attempt = 0; !held.length && attempt < 100; attempt++)
      await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(held.length);
    await click();
    await status("cancelled");
    academicMode = "normal";
    held.splice(0).forEach((resolve) => resolve());
    await status("cancelled");
    assert.deepEqual(writes, []);
    step(
      "Failed academic capture and worker construction never report a clean document; cancellation ignores an actually held capture response and never prepares/uploads/submits",
    );
    academicMode = "missing";
    await click();
    await status("findings");
    await evaluate(
      `Array.from(document.querySelectorAll('[data-submission-document-check] button')).find(button=>button.textContent==='View findings').click()`,
    );
    await wait(
      `document.querySelector('[data-submission-document-check]')?.textContent.includes('author name is missing')`,
    );
    await evaluate("window.__check.sessionChange()");
    await status("stale");
    assert.deepEqual(report.errors, []);
    assert.deepEqual(writes, []);
    step(
      "The captured server author profile uses the same required-name/student-number checks as submission; session invalidation marks the result stale without writing academic data locally",
    );
  }
  report.complete = true;
  save();
  console.log("PASS submission document check; artifacts:", artifacts);
} catch (error) {
  if (host)
    await host.page
      .evaluate(() => {
        const details = document.querySelector(
          "[data-submission-document-check] [data-state=closed]",
        ) as HTMLElement | null;
        details?.click();
      })
      .catch(() => {});
  if (host)
    writeFileSync(
      path.join(artifacts, "failed-state.txt"),
      await host.page.evaluate(() => document.body.innerText).catch(() => ""),
    );
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unknown submission check failure";
  save();
  console.error(
    "FAIL submission document check:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await host?.close();
}
