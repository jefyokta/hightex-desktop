// Opt-in actual browser + Laravel sessions/CSRF, isolated through workflowFixture.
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
    "Usage: bun run test:integration:workflow-web [--server-dir <checkout>] [--chrome-path <executable>]\nReal web pages with temporary Laravel sessions/SQLite/storage and a private Chrome profile.",
  );
  process.exit(0);
}
const serverDir = path.resolve(
  values["server-dir"] ?? path.join(desktopRoot, "../hightex"),
);
const host = await workflowFixture(serverDir);
const report: {
  complete: boolean;
  steps: string[];
  errors: string[];
  requests: { method: string; path: string; status: number }[];
  failure?: string;
} = { complete: false, steps: [], errors: [], requests: [] };
const save = () =>
  writeFileSync(
    path.join(host.artifacts, "workflow-web.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (label: string) => {
  report.steps.push(label);
  save();
};
let vite: { close(): Promise<void> } | undefined;
let browser: { close(): Promise<void> } | undefined;
const pages: {
  screenshot(options: { path: string; fullPage: boolean }): Promise<unknown>;
}[] = [];
const deadline = setTimeout(() => {
  void host.stop().finally(() => process.exit(1));
}, 180000);
try {
  const { fixture, requireServer, vite: dev } = await workflowWebFixture(host);
  vite = dev;
  const puppeteer = requireServer("puppeteer");
  const chrome = await puppeteer.launch({
    headless: true,
    executablePath:
      values["chrome-path"] ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    userDataDir: path.join(host.artifacts, "chrome"),
  });
  browser = chrome;
  const actorPage = async (key: string, width = 1280) => {
    const context = await chrome.createBrowserContext();
    const page = await context.newPage();
    pages.push(page);
    page.setDefaultTimeout(20000);
    await page.setViewport({ width, height: 900 });
    page.on("pageerror", (error: Error) => {
      report.errors.push(error.message);
      save();
    });
    page.on(
      "response",
      (response: {
        url(): string;
        request(): { method(): string };
        status(): number;
      }) => {
        const url = new URL(response.url());
        if (url.protocol === "http:" && url.origin === host.origin)
          report.requests.push({
            method: response.request().method(),
            path: url.pathname,
            status: response.status(),
          });
      },
    );
    await page.goto(host.origin + "/__workflow/session");
    const email = fixture.actors.find(
      (actor) => actor.email === `workflow-demo.${key}@example.test`,
    )!.email;
    const loginStatus = await page.evaluate(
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
      { email, password: host.password },
    );
    assert.ok(
      [0, 302].includes(loginStatus),
      "Cookie login did not redirect: " + loginStatus,
    );
    return page;
  };
  const detail = `/submission/${fixture.submissionId}/detail`;
  const advisor = await actorPage("advisor");
  assert.equal(
    (await advisor.goto(host.origin + detail))?.status(),
    200,
    "Submission page must load",
  );
  await advisor.waitForSelector(
    "[data-guidance-revisions] select:not([disabled])",
  );
  // Laravel 13 accepts the browser's same-origin Fetch Metadata even without a
  // token. Exercise the rejected cross-site/no-token case with the fixture cookie.
  const cookies = await advisor.cookies();
  const forged = await fetch(
    `${host.origin}/submission/${fixture.submissionId}/revisions`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "cross-site",
        Cookie: cookies
          .map(
            (cookie: { name: string; value: string }) =>
              `${cookie.name}=${cookie.value}`,
          )
          .join("; "),
        "X-HighTex-Account-ID": String(
          fixture.actors.find((actor) => actor.email.includes(".advisor@"))!.id,
        ),
      },
      body: "{}",
    },
  );
  assert.equal(
    forged.status,
    419,
    "Cross-site request without CSRF must be rejected",
  );
  await forged.body?.cancel();
  step(
    "Actual detail page and cookie login load; cross-site write without a token is rejected (419)",
  );
  const clickText = async (page: typeof advisor, text: string) => {
    await page.waitForFunction(
      (label: string) =>
        [
          ...document.querySelectorAll<HTMLButtonElement>(
            "[data-guidance-revisions] button",
          ),
        ].some((item) => item.textContent?.trim() === label && !item.disabled),
      {},
      text,
    );
    await page.evaluate((label: string) => {
      const button = [
        ...document.querySelectorAll<HTMLButtonElement>(
          "[data-guidance-revisions] button",
        ),
      ].find((item) => item.textContent?.trim() === label && !item.disabled);
      if (!button) throw Error("Missing enabled action: " + label);
      button.click();
    }, text);
  };
  const waitStatus = (page: typeof advisor, text: string) =>
    page.waitForFunction(
      (status: string) =>
        [
          ...document.querySelectorAll("[data-revision-id] > [role=status]"),
        ].some((item) => item.textContent === status),
      {},
      text,
    );
  await advisor.select(
    "[data-guidance-revisions] select",
    await advisor.$eval(
      "[data-guidance-revisions] select",
      (el: HTMLSelectElement) => el.options[1].value,
    ),
  );
  await advisor.type(
    "[data-guidance-revisions] textarea",
    "Perjelas metode penelitian melalui web.",
  );
  await clickText(advisor, "Tambahkan instruksi");
  await advisor.waitForSelector("[data-revision-id]");
  await waitStatus(advisor, "Terbuka");
  const revisionId = await advisor.$eval(
    "[data-revision-id]",
    (el: HTMLElement) => el.dataset.revisionId,
  );
  step(
    "Assigned advisor creates an anchored instruction through the actual web panel",
  );
  const student = await actorPage("student", 390);
  await student.goto(host.origin + detail);
  await student.waitForSelector("[data-revision-id]");
  assert.equal(await student.$("[data-guidance-revisions] select"), null);
  await clickText(student, "Mulai kerjakan");
  await waitStatus(student, "Dikerjakan");
  const replyAttempts: string[] = [];
  await student.setRequestInterception(true);
  student.on(
    "request",
    (request: {
      method(): string;
      postData(): string | undefined;
      abort(reason: string): Promise<void>;
      continue(): Promise<void>;
    }) => {
      if (request.method() === "PATCH") {
        const body = JSON.parse(request.postData() ?? "{}");
        if (body.action === "reply") {
          replyAttempts.push(body.request_id);
          if (replyAttempts.length === 1) {
            void request.abort("failed");
            return;
          }
        }
      }
      void request.continue();
    },
  );
  await student.type(
    "[data-revision-id] textarea",
    "Metode sudah diperjelas pada draft saya.",
  );
  await clickText(student, "Kirim balasan");
  await student.waitForFunction(() =>
    document
      .querySelector("[data-guidance-revisions] [role=alert]")
      ?.textContent?.includes("belum dapat dipastikan"),
  );
  assert.equal(
    await student.$eval(
      "[data-revision-id] textarea",
      (el: HTMLTextAreaElement) => el.value,
    ),
    "Metode sudah diperjelas pada draft saya.",
  );
  await clickText(student, "Muat ulang revisi");
  await student.waitForFunction(() =>
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        "[data-guidance-revisions] button",
      ),
    ].some(
      (item) =>
        item.textContent === "Kirim ulang percobaan yang sama" &&
        !item.disabled,
    ),
  );
  await clickText(student, "Kirim ulang percobaan yang sama");
  await student.waitForFunction(
    () =>
      document.querySelector<HTMLTextAreaElement>("[data-revision-id] textarea")
        ?.value === "",
  );
  assert.equal(replyAttempts.length, 2);
  assert.equal(replyAttempts[0], replyAttempts[1]);
  await clickText(student, "Siap ditinjau");
  await waitStatus(student, "Siap ditinjau");
  assert.equal(
    await student.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    false,
    "Phone view must not overflow horizontally",
  );
  await student.screenshot({
    path: path.join(host.artifacts, "student-phone.png"),
    fullPage: true,
  });
  step(
    "Student phone view progresses, retains a failed reply draft, reconciles and retries the same request ID, then marks ready; no horizontal overflow",
  );
  await clickText(advisor, "Muat ulang revisi");
  await waitStatus(advisor, "Siap ditinjau");
  await clickText(advisor, "Tandai selesai");
  await waitStatus(advisor, "Selesai oleh dosen");
  await clickText(advisor, "Buka kembali");
  await waitStatus(advisor, "Terbuka");
  await advisor.goto(
    `${host.origin}/submission/${fixture.documentId}/review?submission_id=${fixture.submissionId}`,
  );
  await advisor.waitForSelector("[data-revision-id]");
  await advisor.screenshot({
    path: path.join(host.artifacts, "advisor-desktop.png"),
    fullPage: true,
  });
  step(
    "Advisor refreshes, resolves and reopens; original revision identity retained",
  );
  const other = await actorPage("other-advisor");
  const forbidden = await other.goto(host.origin + detail);
  assert.equal(forbidden?.status(), 401);
  const statuses = await other.evaluate(
    async ({ id, actorId }: { id: number; actorId: number }) => {
      const csrf = (await (await fetch("/__workflow/session")).json()).csrf;
      const headers = {
        Accept: "application/json",
        "X-CSRF-TOKEN": csrf,
        "X-HighTex-Account-ID": String(actorId),
      };
      return Promise.all(
        ["source", "revisions"].map(
          async (operation) =>
            (await fetch(`/submission/${id}/${operation}`, { headers })).status,
        ),
      );
    },
    {
      id: fixture.submissionId,
      actorId: fixture.actors.find((actor) =>
        actor.email.includes(".other-advisor@"),
      )!.id,
    },
  );
  assert.deepEqual(statuses, [403, 403]);
  assert.equal(
    await advisor.$eval(
      "[data-revision-id]",
      (el: HTMLElement) => el.dataset.revisionId,
    ),
    revisionId,
  );
  step(
    "Other active advisor cannot view the submission, source or revision list",
  );
  assert.deepEqual(report.errors, []);
  report.complete = true;
  save();
  console.log("PASS actual workflow web; artifacts:", host.artifacts);
} catch (error) {
  if (pages.length)
    await pages[pages.length - 1]
      .screenshot({
        path: path.join(host.artifacts, "failed-page.png"),
        fullPage: true,
      })
      .catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unexpected web fixture failure";
  save();
  console.error(
    "FAIL workflow web:",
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
