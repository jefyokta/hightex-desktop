import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createDevStackPlan, runDevStack } from "../tooling/dev-stack.mjs";

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "hightex-stack-unit-"));
  const desktop = path.join(root, "desktop space $(literal)"),
    server = path.join(root, "server space $(literal)");
  mkdirSync(desktop);
  mkdirSync(server);
  writeFileSync(
    path.join(desktop, "package.json"),
    JSON.stringify({ scripts: { dev: "vite" } }),
  );
  writeFileSync(
    path.join(server, "composer.json"),
    JSON.stringify({
      scripts: {
        dev: ["Composer\\Config::disableProcessTimeout", "npx concurrently"],
      },
    }),
  );
  writeFileSync(path.join(server, ".env"), "PRIVATE_TOKEN=do-not-print");
  return { root, desktop, server };
}

test("stack planning reuses scripts with distinct ports and passes checkout paths as cwd data", () => {
  const fixturePaths = fixture();
  try {
    const plan = createDevStackPlan(fixturePaths);
    expect(plan.commands.map((command) => command.command)).toEqual([
      "composer run dev",
      "bun run dev",
    ]);
    expect(plan.commands.map((command) => command.cwd)).toEqual([
      fixturePaths.server,
      fixturePaths.desktop,
    ]);
    expect(new Set(Object.values(plan.urls)).size).toBe(3);
    expect(plan.commands[1].env).toEqual({
      LOCAL_SERVER: "http://127.0.0.1:8000",
    });
    expect(JSON.stringify(plan)).not.toContain("PRIVATE_TOKEN");
    expect(JSON.stringify(plan)).not.toContain("do-not-print");
  } finally {
    rmSync(fixturePaths.root, { recursive: true, force: true });
  }
});

test("invalid manifests and missing process runner fail before starting either application", async () => {
  const fixturePaths = fixture();
  try {
    const plan = createDevStackPlan(fixturePaths);
    await expect(runDevStack(plan)).rejects.toThrow("locked dependencies");
    writeFileSync(
      path.join(fixturePaths.server, "composer.json"),
      JSON.stringify({ scripts: { dev: [] } }),
    );
    expect(() => createDevStackPlan(fixturePaths)).toThrow("no dev script");
    writeFileSync(
      path.join(fixturePaths.desktop, "package.json"),
      "invalid json",
    );
    expect(() => createDevStackPlan(fixturePaths)).toThrow("Cannot read");
  } finally {
    rmSync(fixturePaths.root, { recursive: true, force: true });
  }
});

test("invalid CLI options fail before preflight or development startup", () => {
  for (const args of [["--unknown"], ["--server-dir", ""], ["--server-dir"]]) {
    const result = spawnSync(
      "node",
      [path.resolve("tooling/dev-stack.mjs"), ...args],
      { encoding: "utf8", timeout: 5000 },
    );
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
  }
});
