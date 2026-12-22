// Actual dashboard menu and shared comparator, native IndexedDB and real archives.
// Cloud/review/file IPC uses scoped fixtures, no application database or build.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { zipSync, strToU8 } from "fflate";
import { createHash } from "node:crypto";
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
    "Usage: bun tests/integration/local-submission-changes.integration.ts [--chrome-path <executable>] [--server-dir <checkout>]\nActual Dashboard menu/shared comparator, native IndexedDB/archives; fixture cloud/review IPC, no build.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(
  path.join(tmpdir(), "hightex-local-submission-changes-"),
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
    path.join(artifacts, "local-submission-changes.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
let accountId = "12",
  multi = true,
  purged = false,
  linked = true,
  editorOpen = false,
  deny = false,
  deferFile = false,
  explicitSnapshot = false;
const held: (() => void)[] = [],
  requests: { kind: string; input?: Record<string, string> }[] = [];
const cloud = () => ({
  accountId,
  serverUrl: "https://fixture.test/api/",
  sessionId: "cloud-" + accountId,
});
const review = () => ({ ...cloud(), sessionId: "review-" + accountId });
const summary = (id: string, recipientId: string): SubmissionSummary => ({
  id,
  recipientId,
  documentId: "server-doc",
  title: "Thesis",
  studentName: "Student",
  ownerId: "12",
  status: "reviewed",
  createdAt: null,
  reviewedAt: null,
  recipientName: recipientId === "24" ? "Advisor A" : "Advisor B",
  recipientRoles: {},
  snapshotPurgedAt: purged && id === "10" ? "2026-12-04" : null,
});
const history = () => [
  summary("8", "24"),
  summary("10", "24"),
  ...(multi ? [summary("11", "25")] : []),
];
const file = (id: string) =>
  zipSync({
    "manifest.json": strToU8(
      JSON.stringify({
        schema_version: 2,
        format: "json",
        document: {
          id: "archive-workspace",
          title: { id: "Thesis", en: "" },
          category: "1",
          keywords: { id: [], en: [] },
        },
      }),
    ),
    "files/chapters/1.json": strToU8(
      JSON.stringify([
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: id === "8" ? "Selected submission 8" : "Last sent to " + (id === "11" ? "Advisor B" : "Advisor A"),
            },
          ],
        },
      ]),
    ),
  });
const entry = `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{BrowserRouter}from'react-router-dom';import'/src/App.css';
import{Dashboard}from'/src/pages/local.tsx';import{SubmissionOverviewProvider,useSubmissionOverview}from'/src/context/submission-overview-context.tsx';
import{UserContext}from'/src/context/user-context.tsx';import{ConfigContext}from'/src/context/config-context.tsx';import{MultiSelectProvider}from'/src/context/multi-select-context.tsx';
import{HighTexDB}from'/src/editor/storage/hightex-db.ts';import{emptyAuthorProfile}from'/src/utils/document-profile.ts';import{setCurrentLanguage}from'/src/utils/lang.ts';
import{LocalSubmissionComparison}from'/src/components/submission/local-submission-comparison.tsx';
const db=HighTexDB.getInstance();await db.open();await db.documents.put({id:'local-doc',title:'Thesis',altTitle:'',category:'1',config:{},keywords:{indonesian:[],english:[]},updatedAt:new Date('2026-12-04')});
await db.chapters.put({id:'local-doc.1',content:[{type:'paragraph',attrs:{id:'local-para'},content:[{type:'text',text:'Local text after editing'}]}]});
const original=JSON.stringify({documents:await db.documents.toArray(),chapters:await db.chapters.toArray()});
const sessions=new Set(),workspaces=new Set();let setLanguage,setUser,setExplicit,refreshOverview;
window.__changes={language:value=>setLanguage(value),refresh:()=>refreshOverview(),session:value=>{setUser({id:value,roles:[{name:'student'}]});for(const listener of sessions)listener()},
 explicit:value=>setExplicit(value),update:async(text='Updated while comparing')=>db.chapters.put({id:'local-doc.1',content:[{type:'paragraph',attrs:{id:'local-para'},content:[{type:'text',text}]}]}),
 unchanged:async()=>JSON.stringify({documents:await db.documents.toArray(),chapters:await db.chapters.toArray()})===original};
window.session={onChange:listener=>{sessions.add(listener);return()=>sessions.delete(listener)}};
window.workspaces={state:async()=>({activeId:'cloud',profiles:[{id:'cloud',type:'cloud'}]}),onChange:listener=>{workspaces.add(listener);return()=>workspaces.delete(listener)}};
window.profile={get:async()=>({...emptyAuthorProfile(),name:'Student',isCloud:false}),picture:async()=>false};
window.editor={has:()=>window.fixtureIPC('has'),open:async()=>{}};
window.hightex={categoryFormats:async()=> (await window.hightex.categories()).map(category=>({category})), categories:async()=>[{id:1,name:'Thesis',variant:'thesis',chapters:[{chapter:'1',title:'Introduction'}]}],onCategoriesChanged:()=>()=>{},
 cloud:{context:()=>window.fixtureIPC('cloud-context'),binding:(sessionId,documentId)=>window.fixtureIPC('binding',{sessionId,documentId})},
 submission:{context:()=>window.fixtureIPC('context'),list:()=>window.fixtureIPC('list'),history:input=>window.fixtureIPC('history',input),file:async input=>{const response=await window.fixtureIPC('file',input);return response.ok?{ok:true,data:{...response.data,file:new Uint8Array(response.data.file)}}:response}}};
function Controls(){const overview=useSubmissionOverview();refreshOverview=overview.refresh;return null}
function App(){const[language,change]=useState('id'),[user,changeUser]=useState({id:'12',roles:[{name:'student'}]}),[explicit,changeExplicit]=useState(false);setLanguage=change;setUser=changeUser;setExplicit=changeExplicit;setCurrentLanguage(language);
return <ConfigContext.Provider value={{config:{language},saveConfig:async()=>{},resetConfig:async()=>{}}}><UserContext.Provider value={{user,refresh:async()=>{}}}><BrowserRouter><SubmissionOverviewProvider><MultiSelectProvider><Controls/><div className="workspace p-4"><Dashboard/>
{explicit&&<LocalSubmissionComparison documentId="local-doc" previous={{id:'8',recipientId:'24'}} open onOpenChange={changeExplicit}/>}</div></MultiSelectProvider></SubmissionOverviewProvider></BrowserRouter></UserContext.Provider></ConfigContext.Provider>}
createRoot(document.getElementById('root')).render(<App/>);`;
let host: Awaited<ReturnType<typeof desktopUIFixture>> | undefined,
  screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => process.exit(1), 90000);
try {
  host = await desktopUIFixture({
    artifacts,
    entry,
    entryName: "local-submission-changes",
    serverDir: values["server-dir"],
    chromePath: values["chrome-path"],
    serve: (url) => url === "/",
  });
  const page = host.page;
  await page.setViewport({ width: 1200, height: 950 });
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
    async (kind: string, input?: Record<string, string>) => {
      requests.push({ kind, input });
      if (kind === "has") return editorOpen;
      if (kind === "cloud-context") return cloud();
      if (kind === "context") return { ok: true, data: review() };
      if (kind === "list")
        return {
          ok: true,
          data: {
            session: review(),
            audience: "student",
            items: accountId === "12" ? history() : [],
          },
        };
      assert.ok(input);
      if (kind === "binding") {
        assert.equal(input.sessionId, cloud().sessionId);
        assert.equal(input.documentId, "local-doc");
        return linked
          ? {
              ...cloud(),
              localDocumentId: "local-doc",
              serverDocumentId: "server-doc",
              baseSha256: "base",
            }
          : null;
      }
      assert.equal(input.sessionId, review().sessionId);
      assert.equal(input.documentId, "server-doc");
      if (kind === "history")
        return deny
          ? { ok: false, error: { code: "forbidden" } }
          : {
              ok: true,
              data: {
                session: review(),
                documentId: "server-doc",
                ownerId: accountId,
                items: accountId === "12" ? history() : [],
              },
            };
      assert.equal(kind, "file");
      assert.ok(
        explicitSnapshot ? input.submissionId === "8" : ["10", "11"].includes(input.submissionId),
        "Use the requested snapshot in revision work and the latest per recipient in the dashboard",
      );
      const bytes = file(input.submissionId),
        session = review();
      if (deferFile) await new Promise<void>((resolve) => held.push(resolve));
      return {
        ok: true,
        data: {
          session,
          documentId: "server-doc",
          submissionId: input.submissionId,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          file: Array.from(bytes),
        },
      };
    },
  );
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  const evaluate = (expression: string) => page.evaluate(expression);
  const open = async () => {
    await page.click("[data-tour=document-actions]");
    await page.waitForSelector("[role=menuitem]");
    await evaluate(
      `Array.from(document.querySelectorAll('[role=menuitem]')).find(item=>item.textContent.includes('Lihat perubahan sejak pengajuan')||item.textContent.includes('Changes since submission')).click()`,
    );
    await wait(
      `document.querySelector('[data-tour="branch-comparison-dialog"]')`,
    );
  };
  const close = async () => {
    await page.click("[data-tour=branch-comparison-dialog] [data-slot=dialog-close]");
    await wait(
      `!document.querySelector('[data-tour="branch-comparison-dialog"]')`,
    );
  };
  await page.goto(host.origin);
  await wait(`document.querySelector('[data-tour=document-actions]')`);
  // Overview must have resolved before the optional action is available.
  await wait(`window.__changes.refresh`);
  await open();
  await wait(
    `document.querySelector('[data-local-comparison-recipient]')?.options.length===3`,
  );
  assert.equal(
    await evaluate(
      `document.querySelectorAll('[data-comparison-pane]').length`,
    ),
    0,
  );
  assert.equal(requests.filter((item) => item.kind === "file").length, 0);
  await page.select("[data-local-comparison-recipient]", "24");
  await wait(
    `document.querySelector('[data-comparison-pane=main]')?.textContent.includes('Last sent to Advisor A')`,
  );
  await wait(
    `document.querySelector('[data-comparison-pane=branch]')?.textContent.includes('Local text after editing')`,
  );
  const compareUi = (await evaluate(
    `(()=>({summary:Boolean(document.querySelector('[data-comparison-summary]')),changes:document.querySelectorAll('[data-comparison-change]').length,current:document.querySelectorAll('[data-comparison-change][aria-current=true]').length,selectedLabel:document.querySelector('[data-comparison-entry]')?.getAttribute('aria-label')}))()`,
  )) as {
    summary: boolean;
    changes: number;
    current: number;
    selectedLabel?: string;
  };
  assert.equal(compareUi.summary, true);
  assert.ok(compareUi.changes >= 1);
  assert.equal(compareUi.current, 1);
  assert.ok(compareUi.selectedLabel);
  await evaluate(
    `Promise.all(document.getAnimations().filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished.catch(()=>{})))`,
  );
  await page.screenshot({
    path: path.join(artifacts, "changes-wide-id.png"),
    fullPage: true,
  });
  assert.deepEqual(
    requests
      .filter((item) => item.kind === "file")
      .map((item) => item.input?.submissionId),
    ["10"],
  );
  assert.equal(await evaluate("window.__changes.unchanged()"), true);
  await page.select("[data-local-comparison-recipient]", "25");
  await wait(
    `document.querySelector('[data-comparison-pane=main]')?.textContent.includes('Last sent to Advisor B')`,
  );
  step(
    "Actual dashboard menu opens one shared comparator; multiple recipients require a choice, correct newest snapshot downloaded, local/rendered context preserved and source unchanged",
  );
  await evaluate(`window.__changes.language('en')`);
  await page.setViewport({ width: 390, height: 900 });
  await wait(
    `document.querySelector('[data-tour="branch-comparison-dialog"]')?.textContent.includes('Changes since submission')`,
  );
  assert.equal(
    await evaluate(
      `Boolean(document.querySelector('[data-comparison-summary]')) && Boolean(document.querySelector('[data-comparison-menu]'))`,
    ),
    true,
  );
  await wait(
    `(()=>{const r=document.querySelector('[data-tour="branch-comparison-dialog"]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()`,
  );
  await evaluate(
    `new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('[data-tour="branch-comparison-dialog"]').getBoundingClientRect().right<=innerWidth`,
    ),
    true,
  );
  await page.screenshot({
    path: path.join(artifacts, "changes-phone-en.png"),
    fullPage: true,
  });
  await evaluate("window.__changes.update()");
  await wait(`document.querySelector('[data-comparison-stale]')`);
  assert.equal(
    await evaluate(
      `document.querySelector('[data-comparison-pane=branch]').textContent.includes('Local text after editing')`,
    ),
    true,
  );
  await page.click("[data-comparison-stale] button");
  await wait(
    `document.querySelector('[data-comparison-pane=branch]')?.textContent.includes('Updated while comparing')`,
  );
  multi = false;
  await evaluate(`window.__changes.update('Second local update')`);
  await wait(`document.querySelector('[data-comparison-stale]')`);
  await page.click("[data-comparison-stale] button");
  await wait(
    `document.querySelector('[data-local-comparison-recipient]')?.options.length===2 && !document.querySelector('[data-comparison-pane]')`,
  );
  await page.select("[data-local-comparison-recipient]", "24");
  await wait(
    `document.querySelector('[data-comparison-pane=main]')?.textContent.includes('Last sent to Advisor A')`,
  );
  step(
    "ID/EN and settled390px fit pass; source changes mark old content stale until explicit Refresh; a vanished recipient does not silently switch versions and the remaining recipient can be selected",
  );
  await close();
  multi = false;
  purged = true;
  const downloads = requests.filter((item) => item.kind === "file").length;
  await open();
  await wait(
    `document.querySelector('[role=alert]')?.textContent.includes('previous snapshot')`,
  );
  assert.equal(
    requests.filter((item) => item.kind === "file").length,
    downloads,
  );
  await close();
  purged = false;
  editorOpen = true;
  await open();
  await wait(`document.querySelector('[role=alert]')`);
  assert.equal(
    requests.filter((item) => item.kind === "file").length,
    downloads,
  );
  await close();
  editorOpen = false;
  linked = false;
  await open();
  await wait(`document.querySelector('[role=alert]')`);
  assert.equal(
    requests.filter((item) => item.kind === "file").length,
    downloads,
  );
  await close();
  linked = true;
  deny = true;
  await open();
  await wait(`document.querySelector('[role=alert]')`);
  assert.equal(
    requests.filter((item) => item.kind === "file").length,
    downloads,
  );
  step(
    "Latest purged snapshot, open local editor, unlinked document and forbidden history show existing error/retry states without downloading an older or unauthorized snapshot",
  );
  await close();
  deny = false;
  explicitSnapshot = true;
  await evaluate("window.__changes.explicit(true)");
  await wait(
    `document.querySelector('[data-comparison-pane=main]')?.textContent.includes('Selected submission 8')`,
  );
  assert.equal(await evaluate(`document.querySelector('[data-comparison-side-picker]').textContent.includes('Advisor A · #8')`), true);
  assert.equal(await page.$("[data-local-comparison-recipient]"), null);
  await close();
  explicitSnapshot = false;
  deferFile = true;
  await open();
  for (let attempt = 0; !held.length && attempt < 100; attempt++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(
    held.length,
    "The file request must be in flight before testing close",
  );
  await close();
  deferFile = false;
  held.splice(0).forEach((resolve) => resolve());
  assert.equal(await page.$('[data-tour="branch-comparison-dialog"]'), null);
  await open();
  await wait(`document.querySelector('[data-comparison-pane=main]')`);
  accountId = "13";
  await evaluate(`window.__changes.session('13')`);
  await wait(
    `!document.querySelector('[data-comparison-pane]') && document.querySelector('[data-tour="branch-comparison-dialog"] [role=status]')?.textContent.includes('submission')`,
  );
  assert.deepEqual(report.errors, []);
  step(
    "Revision work keeps its explicitly selected snapshot; close ignores an in-flight load, and account change clears the old comparison before a fresh scoped read",
  );
  report.complete = true;
  save();
  console.log("PASS local submission changes; artifacts:", artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : String(error);
  save();
  console.error(
    "FAIL local submission changes:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await host?.close();
}
