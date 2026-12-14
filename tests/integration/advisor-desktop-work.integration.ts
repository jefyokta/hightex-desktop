// Actual advisor list -> Review -> revision panel; main clients use fixture HTTP.
// Snapshot parsing is real; the document-preview iframe transport is a stub.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { desktopUIFixture } from "./desktop-ui-fixture";
import { SubmissionClient } from "../../electron/clients/submission-client";
import {
  AdvisorClient,
  type AdvisorStoreData,
} from "../../electron/clients/advisor-client";

const { values } = parseArgs({
  options: {
    "chrome-path": { type: "string" },
    "server-dir": { type: "string" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/advisor-desktop-work.integration.ts [--chrome-path <executable>] [--server-dir <checkout>]\nActual advisor list and Review, real clients/snapshot parser, fixture IPC/HTTP/preview, private Chrome profile; no build.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(
  path.join(tmpdir(), "hightex-advisor-desktop-work-"),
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
    path.join(artifacts, "advisor-desktop-work.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
let ready = ["12"],
  legacy = false,
  denied = false,
  purged = false;
const wire = (id: number, status: string, date: string) => ({
  id: `doc-${id}`,
  author: id,
  title: `Document ${id}`,
  author_data: { name: `Student ${id}` },
  submission: [
    {
      id,
      document_id: `doc-${id}`,
      recipient_id: 24,
      recipient_name: "Advisor",
      status,
      created_at: date,
      snapshot_purged_at: purged && id === 12 ? "2026-12-04" : null,
    },
  ],
});
const documents = () =>
  [
    wire(12, "reviewed", "2026-12-03"),
    wire(13, "waiting_for_review", "2026-12-01"),
    wire(14, "on_review", "2026-12-02"),
  ].filter(
    (document) =>
      document.submission[0].status !== "reviewed" ||
      (!legacy && ready.includes(String(document.submission[0].id))),
  );
const credentials = {
  accountId: "24",
  serverUrl: "https://fixture.test/api/",
  token: "fixture-only",
};
const response = (data: unknown) => ({
  ok: true,
  status: 200,
  data,
  headers: new Headers(),
});
const submissions = new SubmissionClient({
  session: () => credentials,
  request: async (endpoint) => {
    assert.equal(endpoint, "/submission?include_revision_work=1");
    return response({
      data: documents(),
      ...(!legacy ? { ready_revision_submissions: ready } : {}),
    });
  },
});
let store: AdvisorStoreData = { documents: {}, pending: {}, completed: [] };
const advisor = new AdvisorClient(submissions, {
  request: async () =>
    response({
      data: [12, 13, 14].map((id) => ({
        advisor_id: 24,
        student_id: id,
        is_active: true,
        is_first_advisor: true,
        student: { id, name: `Student ${id}` },
      })),
    }),
  read: () => store,
  write: (value) => {
    store = value;
  },
});
const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter,Routes,Route} from 'react-router-dom';import {zipSync,strToU8} from 'fflate';
import '/src/App.css';import {AdvisorSubmissions} from '/src/components/submission/advisor-submissions.tsx';import {Review} from '/src/pages/review.tsx';
import {UserContext} from '/src/context/user-context.tsx';import {ConfigContext} from '/src/context/config-context.tsx';import {setCurrentLanguage} from '/src/utils/lang.ts';
import {emptyAuthorProfile} from '/src/utils/document-profile.ts';import {AuthModalProvider} from '/src/context/auth-modal-context.tsx';
let language='id',setLanguage,refresh;const requests=[];window.__work={requests,language:value=>setLanguage(value),refresh:()=>refresh(value=>value+1)};
const session=(await window.fixtureIPC('context')).data;
const bytes=zipSync({'manifest.json':strToU8(JSON.stringify({schema_version:2,format:'json',document:{id:'local-id',title:{id:'Fixture document'},category:'1',keywords:{id:[],en:[]}}})),
 'files/profile.json':strToU8(JSON.stringify({...emptyAuthorProfile(),name:'Fixture student'})),
 'files/chapters/1.json':strToU8(JSON.stringify([{type:'paragraph',content:[{type:'text',text:'Fixture source'}]}]))});
const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
window.workspaces={state:async()=>({activeId:'cloud',profiles:[{id:'cloud',type:'cloud'}]}),onChange:()=>()=>{}};
window.hightex={categories:async()=>[{id:1,name:'Fixture',variant:'thesis',chapters:[]}],submission:{
 preview:async()=>({snapshot:{}}),releasePreview:async()=>{},
 context:async()=>({ok:true,data:session}),advisor:{directory:()=>window.fixtureIPC('directory'),state:input=>window.fixtureIPC('state',input)},
 detail:input=>window.fixtureIPC('detail',input),file:async input=>{requests.push({kind:'file',...input});return{ok:true,data:{session,...input,sha256:sha,file:bytes}}},
 revisions:{list:async input=>{requests.push({kind:'revisions',...input});return{ok:true,data:{session,...input,recipientId:'24',canManage:true,canProgress:false,items:[{id:'revision-1',submissionId:input.submissionId,reviewerId:'24',instruction:'Ready instruction for '+input.submissionId,status:'ready',version:2,createdAt:null,events:[],anchor:{snapshotSha256:sha,chapterId:'1',path:[0],quote:'Fixture source'}}]}}},
 create:async()=>{throw Error('unexpected write')},update:async()=>{throw Error('unexpected write')}}}};
function List(){const[revision,setRevision]=useState(0);refresh=setRevision;return <AdvisorSubmissions revision={revision}/>}
function App(){const[current,change]=useState('id');setLanguage=change;language=current;setCurrentLanguage(language);
return <ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}><UserContext.Provider value={{user:{id:24,roles:[{name:'advisor'}]},refresh:async()=>{}}}><AuthModalProvider><BrowserRouter><div className="workspace p-4"><Routes><Route path="/" element={<List/>}/><Route path="/dashboard/submissions/:documentId/:submissionId" element={<Review/>}/></Routes></div></BrowserRouter></AuthModalProvider></UserContext.Provider></ConfigContext.Provider>}
createRoot(document.getElementById('root')).render(<App/>);`;
let host: Awaited<ReturnType<typeof desktopUIFixture>> | undefined;
let screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => process.exit(1), 90000);
try {
  host = await desktopUIFixture({
    artifacts,
    entry,
    entryName: "advisor-work",
    preview: true,
    serverDir: values["server-dir"],
    chromePath: values["chrome-path"],
    serve: (url) => url === "/" || url.startsWith("/dashboard/submissions/"),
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
    async (kind: string, input?: AdvisorReviewInput) => {
      if (kind === "context") return submissions.context();
      if (kind === "directory")
        return denied
          ? { ok: false, error: { code: "forbidden" } }
          : advisor.directory();
      assert.ok(input);
      assert.equal(
        input.sessionId,
        submissions.context().ok &&
          (submissions.context() as { ok: true; data: ReviewSession }).data
            .sessionId,
      );
      const submission = documents()
        .flatMap((document) =>
          document.submission.map((row) => ({
            id: String(row.id),
            documentId: document.id,
            title: document.title,
            studentName: "Fixture student",
            ownerId: String(document.author),
            status: row.status,
            createdAt: row.created_at,
            reviewedAt: null,
            recipientId: "24",
            recipientName: "Advisor",
            recipientRoles: {},
            snapshotPurgedAt: row.snapshot_purged_at,
          })),
        )
        .find(
          (item) =>
            item.id === input.submissionId &&
            item.documentId === input.documentId,
        );
      assert.ok(submission);
      if (kind === "detail")
        return { ok: true, data: { submission, comments: [] } };
      assert.equal(kind, "state");
      return {
        ok: true,
        data: {
          session: (submissions.context() as { ok: true; data: ReviewSession })
            .data,
          submission,
          comments: [],
          canReview: true,
          active: true,
          pending: null,
        },
      };
    },
  );
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  const origin = host.origin;
  await page.goto(origin);
  await wait(
    `document.querySelectorAll('a[href^="/dashboard/submissions/"]').length===3`,
  );
  assert.deepEqual(
    await page.$$eval(
      'a[href^="/dashboard/submissions/"]',
      (links: HTMLAnchorElement[]) =>
        links.map((link) => link.getAttribute("href")),
    ),
    [
      "/dashboard/submissions/doc-12/12?panel=revisions",
      "/dashboard/submissions/doc-13/13",
      "/dashboard/submissions/doc-14/14",
    ],
  );
  assert.equal(
    await page.$eval(
      'a[href*="panel=revisions"]',
      (link: HTMLElement) => link.textContent,
    ),
    "Tinjau revisi",
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await page.evaluate("document.documentElement.scrollWidth>innerWidth"),
    false,
  );
  await page.screenshot({
    path: path.join(artifacts, "advisor-work-phone-id.png"),
    fullPage: true,
  });
  await page.evaluate(`window.__work.language('en')`);
  await wait(
    `document.querySelector('a[href*="panel=revisions"]').textContent==='Review revisions'`,
  );
  step(
    "Actual advisor list prioritizes reviewed submissions with ready revisions, then pending oldest; direct links, live ID/EN and 390px fit pass",
  );
  await page.click('a[href*="panel=revisions"]');
  await wait(
    `document.querySelector('[data-revision-id="revision-1"]')?.textContent.includes('Ready instruction for 12')`,
  );
  assert.equal(
    await page.evaluate(
      `window.__work.requests.some(item=>item.kind==='file'&&item.documentId==='doc-12'&&item.submissionId==='12')`,
    ),
    true,
  );
  assert.equal(
    await page.evaluate(
      `document.querySelector('[data-guidance-revisions]')?.closest('aside')?.getAttribute('aria-label')`,
    ),
    "Revision requests",
  );
  assert.equal(
    await page.evaluate("document.documentElement.scrollWidth>innerWidth"),
    false,
  );
  await page.screenshot({
    path: path.join(artifacts, "advisor-revisions-phone-en.png"),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate("document.documentElement.scrollWidth>innerWidth"),
    false,
  );
  assert.equal(await page.$("[data-submission-review-dialog]"), null);
  await page.click("[data-submission-review-open]");
  await wait(
    `document.querySelector('[data-submission-review-dialog]')?.textContent.includes('Review result')`,
  );
  await page.evaluate(
    `Promise.all(document.getAnimations().filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished.catch(()=>{})))`,
  );
  await page.screenshot({
    path: path.join(artifacts, "advisor-review-dialog-phone-en.png"),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate("document.documentElement.scrollWidth>innerWidth"),
    false,
  );
  await page.click("[data-submission-review-done]");
  await wait(`document.querySelector('[data-submission-review-dialog]')===null`);
  step(
    "Ready-work link enters actual Review, verifies/reads the submission archive and opens its real revision panel; preview iframe is a transport stub, review result stays in a phone-sized dialog, no action submitted",
  );
  await page.goto(origin);
  await wait(`document.querySelector('a[href*="panel=revisions"]')`);
  ready = [];
  await page.evaluate("window.__work.refresh()");
  await wait(
    `document.querySelectorAll('a[href^="/dashboard/submissions/"]').length===2`,
  );
  legacy = true;
  await page.evaluate("window.__work.refresh()");
  await wait(
    `document.querySelectorAll('a[href^="/dashboard/submissions/"]').length===2`,
  );
  assert.equal(await page.$('a[href*="panel=revisions"]'), null);
  denied = true;
  await page.evaluate("window.__work.refresh()");
  await wait(`document.querySelector('[role=alert]')`);
  assert.equal(await page.$('a[href^="/dashboard/submissions/"]'), null);
  step(
    "Resolved work disappears on refresh, legacy pending-only response remains useful, and permission failure clears old work",
  );
  denied = false;
  legacy = false;
  ready = ["12"];
  purged = true;
  await page.goto(origin);
  await wait(`document.querySelector('a[href*="panel=revisions"]')`);
  await page.click('a[href*="panel=revisions"]');
  await wait(`document.querySelector('[data-revision-id="revision-1"]')`);
  assert.equal(
    await page.evaluate(
      `window.__work.requests.some(item=>item.kind==='file')`,
    ),
    false,
  );
  assert.ok(await page.$("[role=alert]"));
  assert.deepEqual(report.errors, []);
  step(
    "Purged snapshot keeps authorized revision work reachable through existing Review fallback without attempting an archive download",
  );
  report.complete = true;
  save();
  console.log("PASS advisor desktop work; artifacts:", artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unknown advisor desktop failure";
  save();
  console.error(
    "FAIL advisor desktop work:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await host?.close();
}
