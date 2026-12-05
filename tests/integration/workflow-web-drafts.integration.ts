// New durable-draft behavior on actual Laravel pages. Shared isolated host; no application build.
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
    "Usage: bun tests/integration/workflow-web-drafts.integration.ts [--server-dir <checkout>] [--chrome-path <executable>]\nActual web draft forms, temporary Laravel/SQLite/storage and isolated Chrome profile; no build.",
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
  lastWait: undefined as string | undefined,
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(host.artifacts, "workflow-web-drafts.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (value: string) => {
  report.steps.push(value);
  save();
};
let vite: { close(): Promise<void> } | undefined,
  browser: { close(): Promise<void> } | undefined;
let failedScreenshot: (() => Promise<unknown>) | undefined;
const deadline = setTimeout(() => {
  void host.stop().finally(() => process.exit(1));
}, 150000);
try {
  const { fixture, requireServer, vite: dev } = await workflowWebFixture(host);
  vite = dev;
  const puppeteer = requireServer("puppeteer");
  const profile = path.join(host.artifacts, "chrome");
  const launch = async () =>
    puppeteer.launch({
      headless: true,
      pipe: true,
      timeout: 10000,
      executablePath:
        values["chrome-path"] ??
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      userDataDir: profile,
    });
  let chrome = await launch();
  browser = chrome;
  let page = await chrome.newPage();
  const detail = `/submission/${fixture.submissionId}/detail`,
    endpoint = `/submission/${fixture.submissionId}/revisions`;
  const writes: { method: string; body: string }[] = [];
  let drop: "none" | "applied" | "unapplied" = "none",
    failList = false;
  const observe = async () => {
    page.setDefaultTimeout(16000);
    await page.setViewport({ width: 1100, height: 1000 });
    failedScreenshot = () =>
      page.screenshot({
        path: path.join(host.artifacts, "failed-drafts.png"),
        fullPage: true,
      });
    page.on("pageerror", (error: Error) => {
      report.errors.push(error.message);
      save();
    });
    await page.setRequestInterception(true);
    page.on(
      "request",
      async (request: {
        url(): string;
        method(): string;
        postData(): string;
        headers(): Record<string, string>;
        abort(reason?: string): Promise<void>;
        continue(): Promise<void>;
      }) => {
        const url = new URL(request.url());
        try {
          if (
            url.origin !== host.origin ||
            !url.pathname.startsWith(endpoint)
          ) {
            await request.continue();
            return;
          }
          if (request.method() === "GET" && failList) {
            await request.abort("failed");
            return;
          }
          if (["POST", "PATCH"].includes(request.method())) {
            writes.push({ method: request.method(), body: request.postData() });
            if (drop !== "none") {
              const applied = drop === "applied";
              drop = "none";
              if (applied) {
                const cookies = await page.cookies();
                const headers = {
                  ...request.headers(),
                  cookie: cookies
                    .map(
                      (cookie: { name: string; value: string }) =>
                        `${cookie.name}=${cookie.value}`,
                    )
                    .join("; "),
                };
                const response = await fetch(request.url(), {
                  method: request.method(),
                  headers,
                  body: request.postData(),
                  redirect: "manual",
                });
                assert.ok(
                  [200, 201].includes(response.status),
                  "Forwarded lost-response write failed: " + response.status,
                );
                await response.body?.cancel();
              }
              await request.abort("failed");
              return;
            }
          }
          await request.continue();
        } catch (error) {
          report.errors.push(
            error instanceof Error
              ? error.message
              : "Fixture interceptor failure",
          );
          save();
          await request.abort("failed").catch(() => {});
        }
      },
    );
  };
  const signIn = async (role: string, navigate = true) => {
    const email = fixture.actors.find(
      (actor) => actor.email === `workflow-demo.${role}@example.test`,
    )!.email;
    if (navigate) await page.goto(host.origin + "/__workflow/session");
    const status = await page.evaluate(
      async ({ email, password }: { email: string; password: string }) => {
        let csrf = (await (await fetch("/__workflow/session")).json()).csrf;
        await fetch("/logout", {
          method: "POST",
          redirect: "manual",
          headers: { "X-CSRF-TOKEN": csrf },
        });
        csrf = (await (await fetch("/__workflow/session")).json()).csrf;
        const response = await fetch("/login", {
          method: "POST",
          redirect: "manual",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-TOKEN": csrf,
            Accept: "application/json",
          },
          body: JSON.stringify({ email, password }),
        });
        // Keep the tab's actor stale when testing account-header protection, with fresh CSRF.
        const fresh = (await (await fetch("/__workflow/session")).json()).csrf;
        document
          .querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
          ?.setAttribute("content", fresh);
        return response.status;
      },
      { email, password: host.password },
    );
    assert.ok(
      [0, 302].includes(status),
      "Fixture cookie login failed: " + status,
    );
  };
  const wait = (expression: string) => {
    report.lastWait = expression;
    save();
    return page.waitForFunction(expression);
  };
  const click = async (text: string) => {
    await page.waitForFunction(
      (label: string) =>
        Array.from(
          document.querySelectorAll<HTMLButtonElement>(
            "[data-guidance-revisions] button",
          ),
        ).some(
          (button) => button.textContent?.trim() === label && !button.disabled,
        ),
      {},
      text,
    );
    await page.evaluate(
      (label: string) =>
        Array.from(
          document.querySelectorAll<HTMLButtonElement>(
            "[data-guidance-revisions] button",
          ),
        )
          .find(
            (button) =>
              button.textContent?.trim() === label && !button.disabled,
          )!
          .click(),
      text,
    );
  };
  const value = (selector: string) =>
    page.$eval(selector, (element: HTMLTextAreaElement) => element.value);
  const instruction = "[data-guidance-revisions] form textarea";
  const manageReady = () =>
    page.waitForSelector("[data-guidance-revisions] select:not([disabled])");
  const reply = "[data-revision-id] form textarea";
  const replyReady = () =>
    wait(
      `document.querySelector('${reply}') && !document.querySelector('${reply}').disabled`,
    );
  const apiList = () =>
    page.evaluate(
      async ({
        endpoint,
        accountId,
      }: {
        endpoint: string;
        accountId: string;
      }) => {
        const response = await fetch(endpoint, {
          headers: {
            Accept: "application/json",
            "X-HighTex-Account-ID": accountId,
          },
        });
        return (await response.json()).data;
      },
      {
        endpoint,
        accountId: String(
          fixture.actors.find((actor) => actor.email.includes(".student@"))!.id,
        ),
      },
    );

  await observe();
  await signIn("advisor");
  await page.goto(host.origin + detail);
  await manageReady();
  const selected = await page.$eval(
    "[data-guidance-revisions] select",
    (element: HTMLSelectElement) => element.options[1].value,
  );
  await page.select("[data-guidance-revisions] select", selected);
  await page.type(instruction, "Perjelas metode dari draft tersimpan.");
  await page.reload();
  await manageReady();
  assert.equal(
    await value(instruction),
    "Perjelas metode dari draft tersimpan.",
  );
  await chrome.close();
  chrome = await launch();
  browser = chrome;
  page = await chrome.newPage();
  await observe();
  await signIn("advisor");
  await page.goto(host.origin + detail);
  await manageReady();
  assert.equal(
    await value(instruction),
    "Perjelas metode dari draft tersimpan.",
  );
  assert.equal(await value("[data-guidance-revisions] select"), selected);
  assert.equal(writes.length, 0);
  step(
    "Actual advisor form restores instruction and source after reload and browser-process restart/re-login, with no automatic write",
  );
  drop = "applied";
  await click("Tambahkan instruksi");
  await wait("document.querySelector('[data-revision-pending]')");
  await page.reload();
  await manageReady();
  assert.equal(await value(instruction), "");
  assert.equal(writes.length, 1);
  assert.equal(await page.$("[data-revision-pending]"), null);
  await page.type(reply, "Draft balasan dosen tetap ada.");
  step(
    "Server accepted a create whose response was lost; reload acknowledges it once and clears only the submitted instruction",
  );
  await signIn("student");
  await page.goto(host.origin + detail);
  await replyReady();
  assert.equal(await value(reply), "");
  await page.type(reply, "Balasan mahasiswa sesudah restart.");
  drop = "unapplied";
  await click("Kirim balasan");
  await wait("document.querySelector('[data-revision-pending]')");
  failList = true;
  await page.reload();
  await wait(
    "document.querySelector('[data-revision-pending]') && document.querySelector('[data-guidance-revisions] [role=alert]')",
  );
  assert.equal(writes.length, 2);
  assert.equal(
    await page.evaluate(() =>
      Array.from(
        document.querySelectorAll("[data-revision-pending] button"),
      ).some(
        (button) => button.textContent === "Kirim ulang percobaan yang sama",
      ),
    ),
    false,
  );
  failList = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await click("Kirim ulang percobaan yang sama");
  await replyReady();
  assert.equal(await value(reply), "");
  assert.equal(writes.length, 3);
  assert.equal(writes[1].body, writes[2].body);
  const confirmed = await apiList();
  assert.equal(
    confirmed.items[0].events.filter(
      (event: { action: string }) => event.action === "reply",
    ).length,
    1,
  );
  step(
    "Restored student write stays locked after failed listing; reconnect only reads, then explicit retry keeps the exact payload and produces one reply event",
  );
  await page.type(reply, "Balasan yang perlu ditinjau saat versi berubah.");
  drop = "unapplied";
  await click("Kirim balasan");
  await wait("document.querySelector('[data-revision-pending]')");
  const current = await apiList();
  await page.evaluate(
    async ({
      endpoint,
      item,
      accountId,
    }: {
      endpoint: string;
      item: { id: string; version: number };
      accountId: string;
    }) => {
      const csrf = (await (await fetch("/__workflow/session")).json()).csrf;
      const response = await fetch(`${endpoint}/${item.id}`, {
        method: "PATCH",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-CSRF-TOKEN": csrf,
          "X-HighTex-Account-ID": accountId,
        },
        body: JSON.stringify({
          request_id: crypto.randomUUID(),
          version: item.version,
          action: "in_progress",
        }),
      });
      if (response.status !== 200)
        throw Error("Concurrent fixture action failed");
    },
    {
      endpoint,
      item: current.items[0],
      accountId: String(
        fixture.actors.find((actor) => actor.email.includes(".student@"))!.id,
      ),
    },
  );
  const beforeConflictReload = writes.length;
  await page.reload();
  await replyReady();
  assert.equal(
    await value(reply),
    "Balasan yang perlu ditinjau saat versi berubah.",
  );
  assert.equal(await page.$("[data-revision-pending]"), null);
  assert.equal(writes.length, beforeConflictReload);
  step(
    "A real concurrent revision-version change ends the stale retry while preserving its reply text",
  );
  await signIn("advisor");
  await page.goto(host.origin + detail);
  await manageReady();
  assert.equal(await value(reply), "Draft balasan dosen tetap ada.");
  await page.type(instruction, "Instruksi saat penyimpanan gagal");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as unknown as { restoreDraftStorage(): void }).restoreDraftStorage =
      () => {
        Storage.prototype.setItem = original;
      };
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("hightex:guidance-drafts:"))
        throw Error("fixture quota");
      return original.call(this, key, value);
    };
  });
  await page.type(instruction, " tetap tersedia.");
  const beforeQuota = writes.length;
  await click("Tambahkan instruksi");
  await wait("document.querySelector('[data-revision-draft-error]')");
  assert.equal(await page.$("[data-revision-pending]"), null);
  assert.equal(writes.length, beforeQuota);
  assert.equal(
    await value(instruction),
    "Instruksi saat penyimpanan gagal tetap tersedia.",
  );
  await page.evaluate(() =>
    (
      window as unknown as { restoreDraftStorage(): void }
    ).restoreDraftStorage(),
  );
  await click("Tambahkan instruksi");
  await wait(`document.querySelector('${instruction}').value===''`);
  step(
    "Storage failure keeps unsent text in memory with no false pending operation and no HTTP; explicit submit succeeds after storage recovers",
  );
  await page.type(instruction, "Draft sebelum pergantian akun.");
  await signIn("student", false);
  await click("Tambahkan instruksi");
  await wait(
    "!document.querySelector('[data-guidance-revisions] form') && document.querySelector('[data-guidance-revisions] [role=alert]')",
  );
  await page.reload();
  await replyReady();
  assert.equal(await page.$("[data-guidance-revisions] select"), null);
  assert.equal(
    await value(reply),
    "Balasan yang perlu ditinjau saat versi berubah.",
  );
  await signIn("advisor");
  await page.goto(host.origin + detail);
  await manageReady();
  assert.equal(await value(instruction), "Draft sebelum pergantian akun.");
  assert.equal(await value(reply), "Draft balasan dosen tetap ada.");
  step(
    "Logout/account switch blocks the stale tab, isolates the next account's drafts and restores the original account after fresh login",
  );
  await page.goto(
    `${host.origin}/submission/${fixture.documentId}/review?submission_id=${fixture.submissionId}`,
  );
  await manageReady();
  assert.equal(await value(instruction), "Draft sebelum pergantian akun.");
  assert.equal(await value(reply), "Draft balasan dosen tetap ada.");
  step(
    "Actual detail and review entry points restore the same account/document/submission draft",
  );
  await page.setViewport({ width: 390, height: 900 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({
    path: path.join(host.artifacts, "web-drafts-phone.png"),
    fullPage: true,
  });
  assert.deepEqual(report.errors, []);
  report.complete = true;
  save();
  console.log("PASS actual web revision drafts; artifacts:", host.artifacts);
} catch (error) {
  await failedScreenshot?.().catch(() => {});
  report.failure =
    error instanceof Error ? error.message : "Unknown draft fixture failure";
  save();
  console.error(
    "FAIL web drafts:",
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
