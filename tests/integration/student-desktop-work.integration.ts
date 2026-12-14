// Actual local dashboard/overview -> Review -> revision panel; isolated browser/DB.
// Main client and snapshot parser are real; HTTP/IPC/preview transport is fixture.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { SubmissionClient } from "../../electron/clients/submission-client";
import type {
  GuidanceList,
  RevisionStatus,
  UpdateRevision,
} from "../../shared/guidance-contract";
import { desktopUIFixture } from "./desktop-ui-fixture";

const { values } = parseArgs({
  options: {
    "chrome-path": { type: "string" },
    "server-dir": { type: "string" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/student-desktop-work.integration.ts [--chrome-path <executable>] [--server-dir <checkout>]\nActual student dashboard/overview and revision flow; private Chrome/IndexedDB, fixture IPC/HTTP/preview. No app build.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(
  path.join(tmpdir(), "hightex-student-desktop-work-"),
);
const report = {
  complete: false,
  steps: [] as string[],
  errors: [] as string[],
  lastWait: undefined as string | undefined,
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "student-desktop-work.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
let actor = {
  accountId: "12",
  serverUrl: "https://fixture.test/api/",
  token: "fixture-only",
};
let revisionStatus: RevisionStatus = "in_progress",
  legacy = false,
  failList = false,
  deferList = true;
const held: (() => void)[] = [],
  writes: UpdateRevision[] = [];
let listReads = 0;
const summary = {
  id: "87",
  documentId: "server-doc",
  title: "Fixture thesis",
  studentName: "Student",
  ownerId: "12",
  status: "reviewed" as const,
  createdAt: "2026-12-01",
  reviewedAt: "2026-12-02",
  recipientId: "24",
  recipientName: "Advisor",
  recipientRoles: {},
  snapshotPurgedAt: null,
};
const client = new SubmissionClient({
  session: () => actor,
  request: async (endpoint) => {
    assert.equal(endpoint, "/submission?include_revision_work=1");
    listReads++;
    const document =
      actor.accountId === "12"
        ? {
            id: "server-doc",
            author: 12,
            title: "Fixture thesis",
            submission: [
              {
                id: 87,
                document_id: "server-doc",
                recipient_id: 24,
                status: "reviewed",
              },
            ],
          }
        : null;
    const data = {
      data: { document },
      ...(!legacy
        ? {
            student_revision_work:
              document && ["open", "in_progress"].includes(revisionStatus)
                ? { document_id: "server-doc", submission_id: "87" }
                : null,
          }
        : {}),
    };
    if (deferList) await new Promise<void>((resolve) => held.push(resolve));
    return {
      ok: !failList,
      status: failList ? 503 : 200,
      headers: new Headers(),
      data,
    };
  },
});
const context = () => {
  const response = client.context();
  assert.ok(response.ok);
  return response.data;
};
const revisions = (): GuidanceList => ({
  session: context(),
  documentId: "server-doc",
  submissionId: "87",
  recipientId: "24",
  canManage: false,
  canProgress: true,
  items: [
    {
      id: "revision-1",
      submissionId: "87",
      reviewerId: "24",
      instruction: "Continue this revision",
      status: revisionStatus,
      version: 1 + writes.length,
      createdAt: null,
      anchor: {
        snapshotSha256: "a".repeat(64),
        chapterId: "1",
        path: [0],
        quote: "Fixture source",
      },
      events: writes.map((input, index) => ({
        id: String(index),
        requestId: input.requestId,
        authorId: "12",
        author: "Student",
        action: input.action,
        message: input.message ?? null,
        createdAt: null,
      })),
    },
  ],
});
const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter,Routes,Route,useNavigate} from 'react-router-dom';import {zipSync,strToU8} from 'fflate';
import '/src/App.css';import {DashboardHome} from '/src/pages/dashboard-home.tsx';import {Review} from '/src/pages/review.tsx';import {HighTexDB} from '/src/editor/storage/hightex-db.ts';
import {UserContext} from '/src/context/user-context.tsx';import {ConfigContext} from '/src/context/config-context.tsx';import {setCurrentLanguage} from '/src/utils/lang.ts';
import {SubmissionOverviewProvider,useSubmissionOverview} from '/src/context/submission-overview-context.tsx';import {MultiSelectProvider} from '/src/context/multi-select-context.tsx';
import {emptyAuthorProfile} from '/src/utils/document-profile.ts';import {AuthModalProvider} from '/src/context/auth-modal-context.tsx';
const db=HighTexDB.getInstance();await db.open();await db.documents.put({id:'local-doc',title:'My local thesis',altTitle:'',category:'1',config:{},keywords:{indonesian:[],english:[]},updatedAt:new Date('2026-12-04')});
const original=JSON.stringify(await db.documents.toArray());let setLanguage,setUser,setWorkspace,workspaceType='cloud';const actions=[];
window.__student={actions,language:value=>setLanguage(value),account:value=>setUser({id:value,roles:[{name:'student'}]}),unchanged:async()=>JSON.stringify(await db.documents.toArray())===original,
 local:()=>{workspaceType='local';window.dispatchEvent(new Event('workspaces:changed'))}};
const bytes=zipSync({'manifest.json':strToU8(JSON.stringify({schema_version:2,format:'json',document:{id:'archive-doc',title:{id:'Submitted thesis'},category:'1',keywords:{id:[],en:[]}}})),
 'files/profile.json':strToU8(JSON.stringify({...emptyAuthorProfile(),name:'Student'})),
 'files/chapters/1.json':strToU8(JSON.stringify([{type:'paragraph',content:[{type:'text',text:'Fixture source'}]}]))});
const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
window.workspaces={state:async()=>({activeId:workspaceType,profiles:[{id:'cloud',type:'cloud'},{id:'local',type:'local'}]}),onChange:()=>()=>{}};
window.editor={open:async(id,file)=>actions.push({id,file})};
window.hightex={categoryFormats:async()=>[{category:{id:1,name:'Thesis',variant:'thesis'}}],categories:async()=>[{id:1,name:'Thesis',variant:'thesis',chapters:[]}],onCategoriesChanged:()=>()=>{},submission:{
 preview:async()=>({snapshot:{}}),releasePreview:async()=>{},
 list:()=>window.fixtureIPC('list'),context:()=>window.fixtureIPC('context'),detail:input=>window.fixtureIPC('detail',input),
 file:async input=>({ok:true,data:{session:(await window.fixtureIPC('context')).data,...input,sha256:sha,file:bytes}}),
 advisor:{state:input=>window.fixtureIPC('state',input)},revisions:{list:input=>window.fixtureIPC('revisions',input),update:input=>window.fixtureIPC('update',input)}}};
function Controls(){const navigate=useNavigate(),overview=useSubmissionOverview();window.__student.navigate=navigate;window.__student.refresh=overview.refresh;window.__student.status={loading:overview.loading,error:overview.error,accountId:overview.result?.session.accountId};return null}
function App(){const[language,change]=useState('id'),[user,changeUser]=useState({id:'12',roles:[{name:'student'}]});setLanguage=change;setUser=changeUser;setCurrentLanguage(language);
return <ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}><UserContext.Provider value={{user,refresh:async()=>{}}}><AuthModalProvider><BrowserRouter><SubmissionOverviewProvider><MultiSelectProvider><Controls/><div className="workspace p-4"><Routes>
 <Route path="/dashboard" element={<DashboardHome/>}/><Route path="/dashboard/projects/local" element={<DashboardHome/>}/><Route path="/dashboard/submissions/:documentId/:submissionId" element={<Review/>}/>
 </Routes></div></MultiSelectProvider></SubmissionOverviewProvider></BrowserRouter></AuthModalProvider></UserContext.Provider></ConfigContext.Provider>}
createRoot(document.getElementById('root')).render(<App/>);`;
let host: Awaited<ReturnType<typeof desktopUIFixture>> | undefined;
let screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => process.exit(1), 90000);
try {
  host = await desktopUIFixture({
    artifacts,
    entry,
    entryName: "student-work",
    preview: true,
    serverDir: values["server-dir"],
    chromePath: values["chrome-path"],
    serve: (url) => url.startsWith("/dashboard"),
  });
  const page = host.page;
  await page.setViewport({ width: 1200, height: 1000 });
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
    "fixtureIPC",
    async (kind: string, input?: AdvisorReviewInput | UpdateRevision) => {
      if (kind === "list") return client.list(true);
      const session = context();
      if (kind === "context") return { ok: true, data: session };
      assert.ok(input);
      assert.equal(input.sessionId, session.sessionId);
      assert.equal(input.documentId, "server-doc");
      assert.equal(input.submissionId, "87");
      if (kind === "detail")
        return { ok: true, data: { submission: summary, comments: [] } };
      if (kind === "state")
        return {
          ok: true,
          data: {
            session,
            submission: summary,
            comments: [],
            canReview: false,
            active: true,
            pending: null,
          },
        };
      if (kind === "update") {
        const action = input as UpdateRevision;
        writes.push(structuredClone(action));
        assert.equal(action.action, "ready");
        revisionStatus = "ready";
      } else assert.equal(kind, "revisions");
      return { ok: true, data: revisions() };
    },
  );
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  const evaluate = (expression: string) => page.evaluate(expression);
  await page.goto(host.origin + "/dashboard");
  await wait(`document.querySelector('[data-document-resume]')`);
  assert.equal(await page.$("[data-document-next-work]"), null);
  assert.ok(held.length);
  assert.equal(writes.length, 0);
  deferList = false;
  held.splice(0).forEach((resolve) => resolve());
  await wait(`document.querySelector('[data-document-next-work]')`);
  assert.equal(await page.$("[data-document-resume]"), null);
  assert.equal(
    await page.$eval("[data-document-next-work]", (link: HTMLAnchorElement) =>
      link.getAttribute("href"),
    ),
    "/dashboard/submissions/server-doc/87?panel=revisions",
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await evaluate("document.documentElement.scrollWidth>innerWidth"),
    false,
  );
  await page.screenshot({
    path: path.join(artifacts, "student-work-phone-id.png"),
    fullPage: true,
  });
  await evaluate(`window.__student.language('en')`);
  await wait(
    `document.querySelector('[data-document-next-work]').textContent==='Work on revisions'`,
  );
  await page.type("[data-tour=document-search]", "local");
  await wait(`!document.querySelector('[data-document-next-work]')`);
  await page.$eval(
    "[data-tour=document-search]",
    (element: HTMLInputElement) => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(element, "");
      element.dispatchEvent(new Event("input", { bubbles: true }));
    },
  );
  await wait(`document.querySelector('[data-document-next-work]')`);
  step(
    "Actual DashboardHome keeps local writing available during remote load, then uses the same primary action for authorized revision work; search, ID/EN and 390px fit pass",
  );
  await page.click("[data-document-next-work]");
  await wait(
    `document.querySelector('[data-revision-id="revision-1"]')?.textContent.includes('Continue this revision')`,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('[data-guidance-revisions]')?.closest('aside')?.getAttribute('aria-label')`,
    ),
    "Revision requests",
  );
  await page.screenshot({
    path: path.join(artifacts, "student-revisions-phone-en.png"),
    fullPage: true,
  });
  await evaluate(
    `Array.from(document.querySelectorAll('[data-revision-id="revision-1"] button')).find(button=>button.textContent==='Ready for review').click()`,
  );
  await wait(
    `document.querySelector('[data-revision-id="revision-1"] [data-slot=badge]')?.textContent==='Ready for review' && !document.querySelector('[data-revision-pending]')`,
  );
  assert.equal(writes.length, 1);
  const previousReads = listReads;
  await evaluate(`window.__student.navigate('/dashboard')`);
  await wait(
    `document.querySelector('[data-document-resume]') && !document.querySelector('[data-document-next-work]')`,
  );
  await wait(
    `document.querySelector('[data-document-resume]')?.disabled===false`,
  );
  assert.ok(listReads > previousReads);
  step(
    "Primary link enters actual Review/archive parser/revision panel; an explicit Ready action sends one update, and returning home rereads work without changing authored data",
  );
  legacy = true;
  await evaluate("window.__student.refresh()");
  await wait(
    `!window.__student.status.loading && document.querySelector('[data-document-resume]')`,
  );
  failList = true;
  await evaluate("window.__student.refresh()");
  await wait(
    `window.__student.status.error==='request_failed' && document.querySelector('[data-document-resume]')`,
  );
  await page.setOfflineMode(true);
  await evaluate(`window.dispatchEvent(new Event('offline'))`);
  await wait(`document.querySelector('[data-document-resume]')`);
  await page.click("[data-document-resume]");
  await wait(`window.__student.actions.length===1`);
  assert.equal(await evaluate("window.__student.unchanged()"), true);
  legacy = false;
  failList = false;
  revisionStatus = "open";
  await page.setOfflineMode(false);
  await evaluate(`window.dispatchEvent(new Event('online'))`);
  await wait(`document.querySelector('[data-document-next-work]')`);
  step(
    "Legacy and failed listing fall back to local writing; offline continue opens the authored document, reconnect restores current revision work",
  );
  deferList = true;
  await evaluate("window.__student.refresh()");
  await wait(
    `!document.querySelector('[data-document-next-work]') && document.querySelector('[data-document-resume]')`,
  );
  actor = { ...actor, accountId: "13", token: "other-account" };
  await evaluate(`window.__student.account('13')`);
  deferList = false;
  held.splice(0).forEach((resolve) => resolve());
  await wait(
    `window.__student.status.accountId==='13' && !window.__student.status.loading && document.querySelector('[data-document-resume]') && !document.querySelector('[data-document-next-work]')`,
  );
  await evaluate("window.__student.local()");
  await wait(`document.querySelector('[data-document-resume]')`);
  assert.equal(await evaluate("window.__student.unchanged()"), true);
  assert.equal(writes.length, 1);
  assert.deepEqual(report.errors, []);
  step(
    "A late request after account change cannot restore another account revision target; switching to a local workspace retains local writing and source data",
  );
  report.complete = true;
  save();
  console.log("PASS student desktop work; artifacts:", artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unknown student desktop failure";
  save();
  console.error(
    "FAIL student desktop work:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await host?.close();
}
