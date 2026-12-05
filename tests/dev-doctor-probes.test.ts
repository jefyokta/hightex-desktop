import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import {
  checkLoopbackPort,
  collectDevChecks,
  type DevDoctorOptions,
} from "../tooling/dev-doctor.mjs";

function installation() {
  const desktop = mkdtempSync(path.join(os.tmpdir(), "hightex-doctor-probe-"));
  for (const file of [
    "node_modules/electron/path.txt",
    "node_modules/electron/dist/fixture-electron",
    "node_modules/better-sqlite3/build/Release/better_sqlite3.node",
  ]) {
    const target = path.join(desktop, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(
      target,
      file.endsWith("path.txt")
        ? "fixture-electron"
        : "fixture artifact, never executed",
    );
  }
  return {
    desktop,
    server: path.join(desktop, "missing-server"),
    close: () => rmSync(desktop, { recursive: true, force: true }),
  };
}

test("native execution is opt-in; default artifact checks do not invoke Electron", async () => {
  const fixture = installation(),
    calls: string[] = [];
  try {
    await collectDevChecks({
      ...fixture,
      command: (program) => {
        calls.push(program);
        return { status: 0, stdout: "1.3.14" };
      },
    });
    expect(calls).toEqual(["bun"]);
  } finally {
    fixture.close();
  }
});

test("native checks use installed Electron Node mode and accept a successful in-memory query", async () => {
  const fixture = installation();
  try {
    let nativeArgs: string[] = [],
      options: Parameters<NonNullable<DevDoctorOptions["command"]>>[2];
    const checks = await collectDevChecks({
      ...fixture,
      native: true,
      command: (program, args, input) => {
        if (program === "bun") return { status: 0, stdout: "1.3.14" };
        expect(program).toBe(
          path.join(
            fixture.desktop,
            "node_modules/electron/dist/fixture-electron",
          ),
        );
        nativeArgs = args;
        options = input;
        return {
          status: 0,
          stdout: JSON.stringify({
            ok: true,
            electron: "43.8.7",
            node: "24.0.0",
            modules: "145",
            sqlite: "3.51.0",
          }),
        };
      },
    });
    expect(nativeArgs[0]).toEndWith("tooling/dev-native-probe.cjs");
    expect(nativeArgs[1]).toBe(fixture.desktop);
    expect(options?.env.ELECTRON_RUN_AS_NODE).toBe("1");
    expect(options?.timeout).toBe(8000);
    expect(checks.find((check) => check.id === "sqlite-electron")?.status).toBe(
      "ok",
    );
    expect(checks.find((check) => check.id === "sqlite-native")?.status).toBe(
      "ok",
    );
    expect(JSON.stringify(checks)).toContain("no application database opened");
  } finally {
    fixture.close();
  }
});

test("native mismatch and host failure report actionable results without raw loader diagnostics", async () => {
  const fixture = installation();
  try {
    for (const result of [
      {
        status: 1,
        stdout: JSON.stringify({ ok: false, code: "abi" }),
        stderr: "PRIVATE_TOKEN=secret",
      },
      {
        status: null,
        stdout: "PRIVATE_TOKEN=secret",
        stderr: "private path or token",
      },
    ]) {
      const checks = await collectDevChecks({
        ...fixture,
        native: true,
        command: (program) =>
          program === "bun" ? { status: 0, stdout: "1.3.14" } : result,
      });
      const native = checks.find((check) => check.id === "sqlite-electron");
      expect(native?.status).toBe("fail");
      expect(native?.message).toContain(
        result.status === 1 ? "install-app-deps" : "no ABI result",
      );
      expect(JSON.stringify(checks)).not.toContain("PRIVATE");
      expect(JSON.stringify(checks)).not.toContain("secret");
    }
  } finally {
    fixture.close();
  }
});

test("native probe refuses the host Node runtime before trying a desktop dependency", () => {
  const result = spawnSync(
    process.execPath,
    [path.resolve("tooling/dev-native-probe.cjs"), "/not-a-desktop"],
    { encoding: "utf8", timeout: 5000 },
  );
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stdout)).toEqual({ ok: false, code: "runtime" });
});

test("invalid port arguments fail before starting a native or network probe", async () => {
  expect((await checkLoopbackPort(0)).status).toBe("fail");
  expect((await checkLoopbackPort(65536)).status).toBe("fail");
  for (const ports of ["0", "8000,65536", "8000,invalid"]) {
    const result = spawnSync(
      process.execPath,
      [path.resolve("tooling/dev-doctor.mjs"), "--native", "--ports", ports],
      { encoding: "utf8", timeout: 5000 },
    );
    expect(result.status).toBe(2);
    expect(result.stdout).toBe("");
  }
});
