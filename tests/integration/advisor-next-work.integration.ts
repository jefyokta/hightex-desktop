// New advisor dashboard work ordering only; actual Laravel pages and temporary data.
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
    "Usage: bun tests/integration/advisor-next-work.integration.ts [--server-dir <checkout>] [--chrome-path <executable>]\nActual dashboard/detail/review, temporary Laravel data and isolated browser. No build.",
  );
  process.exit(0);
}
const serverDir = path.resolve(
  values["server-dir"] ?? path.join(desktopRoot, "../hightex"),
);
const host = await workflowFixture(serverDir);
const report = {
  complete: false,
  steps: [] as string[],
  errors: [] as string[],
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(host.artifacts, "advisor-next-work.json"),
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
  const page = advisor.page;
  screenshot = () =>
    page.screenshot({
      path: path.join(host.artifacts, "failed-next-work.png"),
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
  await page.waitForSelector('[data-dashboard-work][data-work-kind="review"]');
  const reviewHref = await page.$eval(
    "[data-dashboard-work] a",
    (element: HTMLAnchorElement) => element.getAttribute("href"),
  );
  assert.equal(
    reviewHref,
    `/submission/${fixture.documentId}/review?submission_id=${fixture.submissionId}`,
  );
  await page.click("[data-dashboard-work] a");
  await page.waitForSelector(
    "[data-guidance-revisions] select:not([disabled])",
  );
  step(
    "Existing dashboard list offers the pending submission and opens its actual review page",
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
    instruction: "Perjelas sumber untuk dashboard.",
    anchor: source.data.data.locations[0].anchor,
  });
  assert.equal(created.status, 201);
  const ready = await request(student, "PATCH", `${endpoint}/${id}`, {
    request_id: crypto.randomUUID(),
    version: 1,
    action: "ready",
  });
  assert.equal(ready.status, 200);
  await page.goto(host.origin + "/dashboard");
  await page.waitForSelector('[data-work-kind="revisions"]');
  assert.ok(
    (
      await page.$eval(
        "[data-dashboard-work]",
        (element: HTMLElement) => element.textContent,
      )
    ).includes("Revisi siap ditinjau"),
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({
    path: path.join(host.artifacts, "next-work-phone.png"),
    fullPage: true,
  });
  await page.click('[data-work-kind="revisions"] a');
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
    "A student-ready revision replaces the row action with Tinjau revisi; the actual detail page opens at its revision section; 390px has no overflow",
  );
  const completed = await request(
    advisor,
    "POST",
    `/submission/${fixture.documentId}/review`,
    { submission_id: fixture.submissionId },
  );
  assert.ok([0, 302].includes(completed.status));
  await page.goto(host.origin + "/dashboard");
  await page.waitForSelector('[data-work-kind="revisions"]');
  assert.equal(await page.$('[data-work-kind="review"]'), null);
  await page.click('[data-work-kind="revisions"] a');
  await page.waitForSelector(`[data-revision-id="${id}"]`);
  await page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>("[data-revision-id] button"),
    ).some(
      (button) => button.textContent === "Tandai selesai" && !button.disabled,
    ),
  );
  await page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>("[data-revision-id] button"),
    )
      .find((button) => button.textContent === "Tandai selesai")!
      .click(),
  );
  await page.waitForFunction(
    () =>
      document.querySelector("[data-revision-id] [role=status]")
        ?.textContent === "Selesai oleh dosen",
  );
  await page.goto(host.origin + "/dashboard");
  await page.waitForFunction(() =>
    document.body.textContent?.includes(
      "Tidak ada pengajuan yang perlu ditindaklanjuti.",
    ),
  );
  assert.equal(
    await page.$$eval(
      "[data-dashboard-work]",
      (elements: HTMLElement[]) => elements.length,
    ),
    0,
  );
  const detail = await request(advisor, "GET", endpoint);
  assert.equal(detail.data.data.items[0].status, "resolved");
  step(
    "Ready revision stays actionable after the submission review completes; resolving it removes the work row on the next dashboard read without deleting history",
  );
  const other = await actor("other-advisor");
  await other.page.goto(host.origin + "/dashboard");
  await other.page.waitForFunction(() =>
    document.body.textContent?.includes(
      "Tidak ada pengajuan yang perlu ditindaklanjuti.",
    ),
  );
  assert.equal(
    await other.page.$$eval(
      "[data-dashboard-work]",
      (elements: HTMLElement[]) => elements.length,
    ),
    0,
  );
  assert.deepEqual(report.errors, []);
  step(
    "Another active advisor receives no work row belonging to the assigned recipient",
  );
  report.complete = true;
  save();
  console.log("PASS advisor next work; artifacts:", host.artifacts);
} catch (error) {
  await screenshot?.().catch(() => {});
  report.failure =
    error instanceof Error
      ? error.message
      : "Unknown dashboard fixture failure";
  save();
  console.error(
    "FAIL advisor next work:",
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
