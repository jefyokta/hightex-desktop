// New student next-action behavior only; actual Laravel pages and temporary data.
import assert from "node:assert/strict";
import path from "node:path";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { desktopRoot, workflowFixture } from "./workflow-fixture";
import { workflowWebFixture } from "./workflow-web-fixture";
const { values } = parseArgs({
  options: {
    "server-dir": { type: "string" },
    "chrome-path": { type: "string" },
    help: { type: "boolean" },
  },
});
if (values.help) {
  console.log(
    "Usage: bun tests/integration/student-next-work.integration.ts [--server-dir <checkout>] [--chrome-path <executable>]\nActual student dashboard/detail, temporary Laravel data and isolated browser. No build.",
  );
  process.exit(0);
}
const serverDir = path.resolve(
  values["server-dir"] ?? path.join(desktopRoot, "../hightex"),
);
const host = await workflowFixture(serverDir);
const report = {
  complete: false,
  geometry: undefined as unknown,
  steps: [] as string[],
  errors: [] as string[],
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(host.artifacts, "student-next-work.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
let vite: { close(): Promise<void> } | undefined,
  browser: { close(): Promise<void> } | undefined;
let screenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => {
  void host.stop().finally(() => process.exit(1));
}, 120000);
try {
  const {
    fixture,
    requireServer,
    vite: dev,
  } = await workflowWebFixture(host, { dashboard: true });
  vite = dev;
  const puppeteer = requireServer("puppeteer");
  const chrome = await puppeteer.launch({
    headless: true,
    pipe: true,
    timeout: 10000,
    executablePath:
      values["chrome-path"] ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    userDataDir: path.join(host.artifacts, "chrome"),
  });
  browser = chrome;
  const actor = async (role: string) => {
    const context = await chrome.createBrowserContext(),
      page = await context.newPage();
    page.setDefaultTimeout(18000);
    await page.setViewport({ width: 1280, height: 1000 });
    page.on("pageerror", (error: Error) => {
      report.errors.push(error.message);
      save();
    });
    await page.goto(host.origin + "/__workflow/session");
    const account = fixture.actors.find(
      (actor) => actor.email === `workflow-demo.${role}@example.test`,
    )!;
    const status = await page.evaluate(
      async ({ email, password }: { email: string; password: string }) => {
        const { csrf } = await (await fetch("/__workflow/session")).json();
        return (
          await fetch("/login", {
            method: "POST",
            redirect: "manual",
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-TOKEN": csrf,
              Accept: "application/json",
            },
            body: JSON.stringify({ email, password }),
          })
        ).status;
      },
      { email: account.email, password: host.password },
    );
    assert.ok([0, 302].includes(status));
    return { page, account };
  };
  const advisor = await actor("advisor"),
    student = await actor("student");
  const page = student.page;
  screenshot = () =>
    page.screenshot({
      path: path.join(host.artifacts, "failed-student-work.png"),
      fullPage: true,
    });
  const request = async (
    who: typeof advisor,
    method: string,
    endpoint: string,
    body?: unknown,
  ) =>
    who.page.evaluate(
      async ({
        method,
        endpoint,
        body,
        accountId,
      }: {
        method: string;
        endpoint: string;
        body?: unknown;
        accountId: string;
      }) => {
        const { csrf } = await (await fetch("/__workflow/session")).json();
        const response = await fetch(endpoint, {
          method,
          redirect: "manual",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "X-CSRF-TOKEN": csrf,
            "X-HighTex-Account-ID": accountId,
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        return {
          status: response.status,
          data: response.headers
            .get("content-type")
            ?.includes("application/json")
            ? await response.json()
            : undefined,
        };
      },
      { method, endpoint, body, accountId: String(who.account.id) },
    );
  await page.goto(host.origin + "/dashboard");
  await page.waitForFunction(() =>
    document.body.textContent?.includes("Ringkasan akademik"),
  );
  assert.equal(await page.$("[data-student-next-work]"), null);
  assert.ok(await page.$('a[href="hightex://app"]'));
  step(
    "Without open revision work, the actual student dashboard keeps the desktop writing action",
  );
  const endpoint = `/submission/${fixture.submissionId}/revisions`;
  const source = await request(
    advisor,
    "GET",
    `/submission/${fixture.submissionId}/source`,
  );
  assert.equal(source.status, 200);
  const id = crypto.randomUUID();
  const created = await request(advisor, "POST", endpoint, {
    id,
    instruction: "Revisi untuk langkah berikutnya mahasiswa.",
    anchor: source.data.data.locations[0].anchor,
  });
  assert.equal(created.status, 201);
  await page.reload();
  await page.waitForSelector('[data-student-next-work="revision"]');
  assert.equal(
    await page.$eval("[data-student-next-work]", (element: HTMLAnchorElement) =>
      element.getAttribute("href"),
    ),
    `/submission/${fixture.submissionId}/detail#revisions`,
  );
  assert.ok(await page.$('a[href="hightex://app"]'));
  await page.setViewport({ width: 390, height: 900 });
  report.geometry = await page.evaluate(() => {
    const graph = document.querySelector<HTMLElement>(
      "[data-submission-activity]",
    )!;
    return {
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
      graph: { client: graph.clientWidth, scroll: graph.scrollWidth },
    };
  });
  save();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  assert.equal(
    await page.$eval(
      "[data-submission-activity]",
      (graph: HTMLElement) => graph.scrollWidth > graph.clientWidth,
    ),
    true,
  );
  await page.$eval("[data-submission-activity]", (graph: HTMLElement) => {
    graph.focus();
    graph.scrollLeft = graph.scrollWidth;
  });
  assert.equal(
    await page.$eval(
      "[data-submission-activity]",
      (graph: HTMLElement) =>
        graph.scrollLeft > 0 && document.activeElement === graph,
    ),
    true,
  );
  await page.screenshot({
    path: path.join(host.artifacts, "student-next-work-phone.png"),
    fullPage: true,
  });
  await page.click("[data-student-next-work]");
  await page.waitForSelector(`[data-revision-id="${id}"]`);
  assert.equal(new URL(page.url()).hash, "#revisions");
  assert.equal(
    await page.$eval("#revisions", (element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < innerHeight;
    }),
    true,
  );
  step(
    "Open revision changes only the existing primary action; Kerjakan revisi opens the actual authorized source submission, with 390px layout and desktop access retained",
  );
  const started = await request(student, "PATCH", `${endpoint}/${id}`, {
    request_id: crypto.randomUUID(),
    version: 1,
    action: "in_progress",
  });
  assert.equal(started.status, 200);
  await page.goto(host.origin + "/dashboard");
  await page.waitForSelector('[data-student-next-work="revision"]');
  const ready = await request(student, "PATCH", `${endpoint}/${id}`, {
    request_id: crypto.randomUUID(),
    version: 2,
    action: "ready",
  });
  assert.equal(ready.status, 200);
  await page.reload();
  await page.waitForFunction(
    () =>
      document.body.textContent?.includes("Ringkasan akademik") &&
      !document.querySelector("[data-student-next-work]"),
  );
  assert.ok(await page.$('a[href="hightex://app"]'));
  const current = await request(student, "GET", endpoint);
  assert.equal(current.data.data.items[0].status, "ready");
  step(
    "In-progress work remains actionable; ready work returns responsibility to the advisor without changing the snapshot or completing its review",
  );
  assert.deepEqual(report.errors, []);
  report.complete = true;
  save();
  console.log("PASS student next work; artifacts:", host.artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error
      ? error.message
      : "Unknown student dashboard failure";
  save();
  console.error(
    "FAIL student next work:",
    report.failure,
    "Artifacts:",
    host.artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await browser?.close();
  await vite?.close();
  await host.stop();
}
