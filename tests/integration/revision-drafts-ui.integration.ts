// New revision-draft behavior only. Real hook/form + browser storage, fixture IPC.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { desktopRoot } from "./workflow-fixture";
import type {
  GuidanceList,
  GuidanceRevision,
} from "../../shared/guidance-contract";

const { values } = parseArgs({
  options: {
    "chrome-path": { type: "string" },
    "server-dir": { type: "string" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/revision-drafts-ui.integration.ts [--chrome-path <executable>] [--server-dir <checkout>]\nReal revision forms and storage; fixture IPC, isolated Chrome profile. No app build.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-revision-drafts-"));
const report = {
  complete: false,
  steps: [] as string[],
  errors: [] as string[],
  lastWait: undefined as string | undefined,
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "revision-drafts-ui.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
let accountId = "advisor",
  sessionId = "session-one",
  submissionId = "submission-one",
  serverUrl = "https://example.test/api/";
let failList = false,
  deny = false,
  mode: "normal" | "lost-applied" | "lost-unapplied" = "normal";
const writes: { kind: string; input: Record<string, unknown> }[] = [];
const anchor = {
  snapshotSha256: "a".repeat(64),
  chapterId: "1",
  path: [0],
  nodeId: "paragraph",
  quote: "Metode penelitian",
};
const base = (): GuidanceRevision => ({
  id: "revision-one",
  submissionId,
  reviewerId: "advisor",
  instruction: "Perjelas metode",
  anchor,
  status: "open",
  version: 1,
  createdAt: null,
  events: [],
});
let items = [base()];
const context = () => ({ sessionId, accountId, serverUrl });
const data = (): GuidanceList => ({
  session: context(),
  documentId: "document-one",
  submissionId,
  recipientId: "advisor",
  canManage: accountId === "advisor",
  canProgress: accountId === "student",
  items,
});
const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import '/src/App.css';
import {GuidanceRevisions} from '/src/components/submission/guidance-revisions.tsx';
const context=await window.fixtureRequest('context');
window.hightex={submission:{context:async()=>({ok:true,data:await window.fixtureRequest('context')}),revisions:{
 list:input=>window.fixtureRequest('list',input),create:input=>window.fixtureRequest('create',input),update:input=>window.fixtureRequest('update',input)}}};
const snapshot={source:{kind:'submission',session:context,documentId:'document-one',submissionId:context.submissionId},sha256:'a'.repeat(64),
 chapters:[{id:'1',content:[{type:'paragraph',attrs:{id:'paragraph'},content:[{type:'text',text:'Metode penelitian'}]}]}]};
createRoot(document.getElementById('root')).render(<React.StrictMode><main className="mx-auto max-w-3xl p-4"><GuidanceRevisions snapshot={snapshot}/></main></React.StrictMode>);`;
let browser: { close(): Promise<void> } | undefined,
  dev: Awaited<ReturnType<typeof createServer>> | undefined;
let screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => process.exit(1), 90000);
try {
  dev = await createServer({
    root: desktopRoot,
    configFile: false,
    cacheDir: path.join(artifacts, "vite"),
    logLevel: "error",
    plugins: [
      react(),
      tailwind(),
      {
        name: "revision-draft-ui",
        resolveId: (id) => (id === "/__drafts.tsx" ? id : undefined),
        load: (id) => (id === "/__drafts.tsx" ? entry : undefined),
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url !== "/") return next();
            const html = await server.transformIndexHtml(
              "/",
              '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/__drafts.tsx"></script></body></html>',
            );
            res.setHeader("Content-Type", "text/html");
            res.end(html);
          });
        },
      },
    ],
    resolve: {
      alias: { "@": path.join(desktopRoot, "src") },
      dedupe: ["react", "react-dom"],
    },
    server: { host: "127.0.0.1", port: 0 },
  });
  await dev.listen();
  const address = dev.httpServer!.address();
  assert.ok(address && typeof address !== "string");
  const requireServer = createRequire(
    path.join(
      path.resolve(
        values["server-dir"] ?? path.join(desktopRoot, "../hightex"),
      ),
      "package.json",
    ),
  );
  const puppeteer = requireServer("puppeteer");
  save();
  const chrome = await puppeteer.launch({
    headless: true,
    pipe: true,
    timeout: 10000,
    executablePath:
      values["chrome-path"] ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    userDataDir: path.join(artifacts, "chrome"),
  });
  browser = chrome;
  const page = await chrome.newPage();
  page.setDefaultTimeout(12000);
  await page.setViewport({ width: 900, height: 1050 });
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
    "fixtureRequest",
    async (kind: string, input?: Record<string, unknown>) => {
      if (kind === "context") return { ...context(), submissionId };
      if (input?.sessionId !== sessionId)
        return { ok: false, error: { code: "session_changed" } };
      if (deny) return { ok: false, error: { code: "forbidden" } };
      if (kind === "list")
        return failList
          ? { ok: false, error: { code: "request_failed" } }
          : { ok: true, data: data() };
      writes.push({ kind, input: structuredClone(input!) });
      if (mode !== "lost-unapplied") {
        if (kind === "create")
          items.push({
            ...base(),
            id: String(input!.id),
            instruction: String(input!.instruction),
            anchor: input!.anchor as typeof anchor,
          });
        else {
          const item = items.find((item) => item.id === input!.revisionId)!;
          item.events.push({
            id: crypto.randomUUID(),
            requestId: String(input!.requestId),
            authorId: accountId,
            author: accountId,
            action: input!.action as "reply",
            message: input!.message ? String(input!.message) : null,
            createdAt: null,
          });
          item.version++;
        }
      }
      return mode === "normal"
        ? { ok: true, data: data() }
        : { ok: false, error: { code: "request_failed" } };
    },
  );
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  const value = (selector: string) =>
    page.$eval(selector, (element: HTMLTextAreaElement) => element.value);
  const instruction = "[data-guidance-revisions] > form textarea";
  const reply = '[data-revision-id="revision-one"] textarea';
  const ready = () =>
    wait(
      `document.querySelector('${reply}') && !document.querySelector('${reply}').disabled`,
    );
  const reload = async () => {
    await page.reload();
  };
  await page.goto(`http://127.0.0.1:${address.port}/`);
  await ready();
  await page.select("[data-guidance-revisions] select", "1:0");
  await page.type(instruction, "Instruksi draft");
  await page.type(reply, "Draft balasan dosen");
  await reload();
  await ready();
  assert.equal(await value(instruction), "Instruksi draft");
  assert.equal(await value(reply), "Draft balasan dosen");
  assert.equal(await value("[data-guidance-revisions] select"), "1:0");
  assert.equal(writes.length, 0);
  step(
    "Instruction, selected immutable source and reply restore after reload with no automatic write",
  );
  mode = "lost-applied";
  await page.click("[data-guidance-revisions] > form button:last-child");
  await wait("document.querySelector('[data-revision-pending]')");
  assert.equal(writes.length, 1);
  await reload();
  await ready();
  assert.equal(await value(instruction), "");
  assert.equal(await value(reply), "Draft balasan dosen");
  assert.equal(writes.length, 1);
  step(
    "A lost create response reconciles from server records after reload, clears only its matching draft and never reposts",
  );
  accountId = "student";
  sessionId = "student-session";
  await reload();
  await ready();
  assert.equal(await value(reply), "");
  await page.type(reply, "Balasan mahasiswa");
  mode = "lost-unapplied";
  await page.click('[data-revision-id="revision-one"] form button');
  await wait("document.querySelector('[data-revision-pending]')");
  const pendingReply = writes[writes.length - 1]!;
  failList = true;
  sessionId = "student-signed-in-again";
  await reload();
  await wait(
    "document.querySelector('[data-revision-pending]') && document.querySelector('[role=alert]')",
  );
  assert.equal(writes.length, 2);
  assert.equal(
    await page.$eval(
      "[data-revision-pending] button",
      (button: HTMLButtonElement) => button.textContent,
    ),
    "Refresh",
  );
  failList = false;
  await page.click("[data-revision-pending] button");
  await wait(
    "document.querySelector('[data-revision-pending] button')?.textContent==='Try again'",
  );
  mode = "normal";
  await page.click("[data-revision-pending] button");
  await ready();
  assert.equal(writes.length, 3);
  assert.equal(
    writes[writes.length - 1]!.input.requestId,
    pendingReply.input.requestId,
  );
  assert.equal(
    writes[writes.length - 1]!.input.message,
    pendingReply.input.message,
  );
  assert.equal(writes[writes.length - 1]!.input.sessionId, sessionId);
  assert.equal(await value(reply), "");
  step(
    "Failed listing keeps restored writes locked; an explicit retry after a fresh read retains request/payload and uses the current session",
  );
  await page.type(reply, "Balasan saat konflik");
  mode = "lost-unapplied";
  await page.click('[data-revision-id="revision-one"] form button');
  await wait("document.querySelector('[data-revision-pending]')");
  items[0].version++;
  await reload();
  await ready();
  assert.equal(await value(reply), "Balasan saat konflik");
  assert.equal(await page.$("[data-revision-pending]"), null);
  assert.equal(writes.length, 4);
  step(
    "A changed version discards the stale attempt while retaining its reply for explicit review",
  );
  accountId = "advisor";
  sessionId = "advisor-signed-in-again";
  await reload();
  await ready();
  assert.equal(await value(reply), "Draft balasan dosen");
  submissionId = "other-submission";
  await reload();
  await ready();
  assert.equal(await value(reply), "");
  submissionId = "submission-one";
  serverUrl = "https://other.test/api/";
  await reload();
  await ready();
  assert.equal(await value(reply), "");
  serverUrl = "https://example.test/api/";
  deny = true;
  await reload();
  await wait("document.querySelector('[role=alert]')");
  assert.equal(await page.$("textarea"), null);
  deny = false;
  await reload();
  await ready();
  assert.equal(await value(reply), "Draft balasan dosen");
  step(
    "Account, server and submission scopes remain separate; denied access hides forms without deleting the account's draft",
  );
  await page.type(instruction, "Draft saat storage penuh");
  await page.select("[data-guidance-revisions] select", "1:0");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as unknown as { restoreStorage(): void }).restoreStorage = () => {
      Storage.prototype.setItem = original;
    };
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("hightex:revisions:")) throw Error("fixture quota");
      return original.call(this, key, value);
    };
  });
  await page.type(instruction, " tambahan");
  await page.click("[data-guidance-revisions] > form button:last-child");
  await wait("document.querySelector('[data-revision-draft-error]')");
  assert.equal(writes.length, 4);
  assert.equal(await page.$("[data-revision-pending]"), null);
  assert.equal(await value(instruction), "Draft saat storage penuh tambahan");
  await page.evaluate(() =>
    (window as unknown as { restoreStorage(): void }).restoreStorage(),
  );
  mode = "normal";
  await page.click("[data-guidance-revisions] > form button:last-child");
  await ready();
  assert.equal(await value(instruction), "");
  assert.equal(writes.length, 5);
  step(
    "Storage failure preserves in-memory edits, reports the issue and sends nothing until identity can be saved",
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({
    path: path.join(artifacts, "drafts-phone.png"),
    fullPage: true,
  });
  assert.deepEqual(report.errors, []);
  report.complete = true;
  save();
  console.log("PASS revision draft UI; artifacts:", artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unknown fixture failure";
  save();
  console.error(
    "FAIL revision drafts:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await browser?.close();
  await dev?.close();
}
