import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

export const desktopRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export interface WorkflowData {
  documentId: string;
  category: Category;
  actors: { id: number; email: string; identity_number: string }[];
  submissionId?: number;
}

/** All tests use a new database, environment path, storage and loopback server. */
export async function workflowFixture(serverDir: string) {
  for (const file of [
    "vendor/autoload.php",
    "bootstrap/app.php",
    "database/seeders/WorkflowDemoSeeder.php",
  ])
    assert.ok(
      readFileSync(path.join(serverDir, file)).length,
      "Missing server prerequisite: " + file,
    );
  const artifacts = realpathSync(
    mkdtempSync(path.join(tmpdir(), "hightex-workflow-")),
  );
  for (const folder of [
    "storage/framework/cache/data",
    "storage/framework/sessions",
    "storage/framework/views",
    "storage/logs",
    "cache",
    "views",
  ])
    mkdirSync(path.join(artifacts, folder), { recursive: true });
  writeFileSync(
    path.join(artifacts, "workflow-fixture.marker"),
    "isolated-workflow\n",
  );
  writeFileSync(path.join(artifacts, "database.sqlite"), "");
  const reserve = createServer();
  await new Promise<void>((resolve, reject) => {
    reserve.once("error", reject);
    reserve.listen(0, "127.0.0.1", resolve);
  });
  const port = (reserve.address() as { port: number }).port;
  await new Promise<void>((resolve, reject) =>
    reserve.close((error) => (error ? reject(error) : resolve())),
  );
  const origin = `http://127.0.0.1:${port}`;
  const password = randomBytes(24).toString("hex");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    APP_ENV: "testing",
    APP_DEBUG: "false",
    APP_URL: origin,
    APP_KEY: "base64:" + randomBytes(32).toString("base64"),
    DB_CONNECTION: "sqlite",
    DB_URL: "",
    DB_DATABASE: path.join(artifacts, "database.sqlite"),
    CACHE_STORE: "array",
    SESSION_DRIVER: "array",
    QUEUE_CONNECTION: "database",
    MAIL_MAILER: "array",
    LOG_CHANNEL: "null",
    BCRYPT_ROUNDS: "4",
    APP_CONFIG_CACHE: path.join(artifacts, "cache/config.php"),
    APP_ROUTES_CACHE: path.join(artifacts, "cache/routes.php"),
    APP_EVENTS_CACHE: path.join(artifacts, "cache/events.php"),
    APP_SERVICES_CACHE: path.join(artifacts, "cache/services.php"),
    APP_PACKAGES_CACHE: path.join(artifacts, "cache/packages.php"),
    HIGHTEX_WORKFLOW_ROOT: artifacts,
    HIGHTEX_WORKFLOW_SERVER: serverDir,
    HIGHTEX_DEMO_PASSWORD: password,
  };
  const router = path.join(
    desktopRoot,
    "tests/integration/workflow-server.php",
  );
  let child: ReturnType<typeof spawn> | undefined;
  return {
    artifacts,
    origin,
    password,
    env,
    serverDir,
    initialize(): WorkflowData {
      const initialized = spawnSync("php", [router], {
        cwd: serverDir,
        env,
        encoding: "utf8",
        timeout: 30000,
      });
      assert.equal(
        initialized.status,
        0,
        "Isolated Laravel bootstrap failed; no application database was selected.",
      );
      return JSON.parse(initialized.stdout) as WorkflowData;
    },
    async start() {
      child = spawn("php", ["-S", `127.0.0.1:${port}`, router], {
        cwd: serverDir,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let failed = false;
      child.on("error", () => {
        failed = true;
      });
      child.stdout?.resume();
      child.stderr?.resume();
      for (let attempt = 0; attempt < 100; attempt++) {
        if (failed || child.exitCode !== null) break;
        try {
          const response = await fetch(origin + "/up", {
            redirect: "manual",
            signal: AbortSignal.timeout(500),
          });
          await response.body?.cancel();
          if (response.status === 200) return;
        } catch {
          /* bounded readiness wait */
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw Error("Isolated PHP server did not become ready");
    },
    async stop() {
      if (!child || child.exitCode !== null) return;
      const current = child;
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(() => {
          current.kill("SIGKILL");
          resolve();
        }, 1000);
        current.once("exit", () => {
          clearTimeout(timeout);
          resolve();
        });
        current.kill();
      });
    },
  };
}
