import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { collectDevChecks } from "../tooling/dev-doctor.mjs";

test("doctor checks missing prerequisites without network or exposing subprocess diagnostics", async () => {
  const calls: string[] = [];
  const checks = await collectDevChecks({
    desktop: "/missing/hightex-desktop",
    server: "/missing/hightex",
    command: (program: string) => {
      calls.push(program);
      return { status: 1, stdout: "", stderr: "PRIVATE TOKEN=secret" };
    },
    request: () => {
      throw Error("Unexpected network access");
    },
  });
  expect(calls).toEqual(["bun"]);
  expect(
    checks.some((check: { status: string }) => check.status === "fail"),
  ).toBe(true);
  expect(
    checks.find((check: { id: string }) => check.id === "server-health")
      ?.status,
  ).toBe("info");
  expect(JSON.stringify(checks)).not.toContain("PRIVATE");
  expect(JSON.stringify(checks)).not.toContain("secret");
});

test("doctor never probes remote or credential-bearing URLs and does not follow redirects", async () => {
  const base = {
    desktop: "/missing/desktop",
    server: "/missing/server",
    command: () => ({ status: 0, stdout: "1.3.14" }),
  };
  for (const serverUrl of [
    "https://example.com",
    "http://user:secret@localhost:8000",
    "http://localhost:8000?token=secret",
    "http://localhost:8000/private",
    "not a URL",
  ]) {
    const checks = await collectDevChecks({
      ...base,
      serverUrl,
      request: () => {
        throw Error("Unexpected network access");
      },
    });
    expect(
      checks.find((check: { id: string }) => check.id === "server-health")
        ?.status,
    ).toBe("fail");
    expect(JSON.stringify(checks)).not.toContain("secret");
  }
  let called = false;
  const checks = await collectDevChecks({
    ...base,
    serverUrl: "http://127.0.0.1:8000",
    request: async (url: URL, options: RequestInit) => {
      called = true;
      expect(url.href).toBe("http://127.0.0.1:8000/up");
      expect(options.redirect).toBe("manual");
      expect(options.headers).toBeUndefined();
      return new Response("", {
        status: 302,
        headers: { Location: "https://example.com/private" },
      });
    },
  });
  expect(called).toBe(true);
  expect(
    checks.find((check: { id: string }) => check.id === "server-health")
      ?.status,
  ).toBe("fail");
});

test("doctor inspects a sibling server without reading or printing its configuration", async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "hightex-doctor-"));
  try {
    const desktop = path.join(root, "desktop"),
      server = path.join(root, "server");
    mkdirSync(desktop);
    mkdirSync(server);
    for (const file of [
      "artisan",
      "composer.json",
      "composer.lock",
      "vendor/autoload.php",
      "node_modules/vite/package.json",
      ".env",
    ]) {
      const target = path.join(server, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, "PRIVATE TOKEN=secret");
    }
    const checks = await collectDevChecks({
      desktop,
      server,
      command: (program: string) => ({
        status: 0,
        stdout:
          program === "php"
            ? "PHP 8.5.0"
            : program === "composer"
              ? "Composer version 2.9.0"
              : "1.3.14",
      }),
    });
    expect(
      checks.find((check: { id: string }) => check.id === "php")?.status,
    ).toBe("ok");
    expect(
      checks.find((check: { id: string }) => check.id === "composer")?.status,
    ).toBe("ok");
    expect(
      checks.find((check: { id: string }) => check.id === "server:.env")
        ?.status,
    ).toBe("ok");
    expect(JSON.stringify(checks)).not.toContain("PRIVATE");
    expect(JSON.stringify(checks)).not.toContain("secret");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
