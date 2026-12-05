import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { collectDevChecks } from "./dev-doctor.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Compose existing scripts; cwd and env are data, never interpolated shell arguments. */
export function createDevStackPlan({ desktop = root, server } = {}) {
  desktop = path.resolve(desktop);
  server = path.resolve(server ?? path.join(desktop, "../hightex"));
  const manifest = (directory, file) => {
    try {
      return JSON.parse(readFileSync(path.join(directory, file), "utf8"));
    } catch {
      throw Error(
        `Cannot read ${path.join(directory, file)}. Check the checkout path.`,
      );
    }
  };
  const desktopDev = manifest(desktop, "package.json").scripts?.dev;
  const serverDev = manifest(server, "composer.json").scripts?.dev;
  if (typeof desktopDev !== "string" || !desktopDev.trim())
    throw Error("Desktop package.json has no dev script.");
  if (
    !(typeof serverDev === "string" && serverDev.trim()) &&
    !(
      Array.isArray(serverDev) &&
      serverDev.length &&
      serverDev.every(
        (command) => typeof command === "string" && command.trim(),
      )
    )
  )
    throw Error("Server composer.json has no dev script.");
  const origin = "http://127.0.0.1:8000";
  return {
    desktop,
    server,
    urls: {
      server: origin,
      web: "http://127.0.0.1:5174",
      desktop: "http://127.0.0.1:5173",
    },
    commands: [
      {
        name: "server",
        command: "composer run dev",
        cwd: server,
        env: { APP_URL: origin },
      },
      {
        name: "desktop",
        command: "bun run dev",
        cwd: desktop,
        env: { LOCAL_SERVER: origin },
      },
    ],
  };
}

/** The companion already uses concurrently; let it own process trees and signal cleanup. */
export async function runDevStack(plan, run) {
  if (!run) {
    try {
      run = createRequire(path.join(plan.server, "package.json"))(
        "concurrently",
      );
    } catch {
      throw Error(
        "Companion concurrently dependency is missing. Install its locked dependencies first.",
      );
    }
  }
  const execution = run(plan.commands, {
    prefix: "name",
    prefixColors: ["cyan", "magenta"],
    killOthers: ["success", "failure"],
    successCondition: "first",
    restartTries: 0,
  });
  try {
    return { ok: true, exits: await execution.result };
  } catch (error) {
    if (!Array.isArray(error)) throw error;
    return { ok: false, exits: error };
  }
}

async function main(args) {
  let options;
  try {
    options = parseArgs({
      args,
      options: {
        "server-dir": { type: "string" },
        plan: { type: "boolean" },
        help: { type: "boolean" },
      },
    }).values;
  } catch {
    console.error("Invalid arguments. Run bun run dev:stack --help.");
    return 2;
  }
  if (options.help) {
    console.log(
      "Usage: bun run dev:stack [--server-dir <path>] [--plan]\nReuses composer dev and desktop dev. --plan prints commands/ports without starting processes or checking .env contents. Normal mode uses the configured server database/queue and opens the current desktop workspace; prepare dedicated development data first. Ctrl+C stops owned processes.",
    );
    return 0;
  }
  if (options["server-dir"] !== undefined && !options["server-dir"].trim()) {
    console.error("Provide a server checkout path.");
    return 2;
  }
  const plan = createDevStackPlan({ server: options["server-dir"] });
  if (options.plan) {
    console.log(JSON.stringify(plan, null, 2));
    return 0;
  }
  const checks = await collectDevChecks({
    desktop: plan.desktop,
    server: plan.server,
  });
  const failed = checks.filter((check) => check.status === "fail");
  if (failed.length) {
    for (const check of failed) console.error(`${check.id}: ${check.message}`);
    console.error(
      "Run dev:doctor with the same --server-dir to inspect setup. No development process started.",
    );
    return 1;
  }
  if (process.env.ELECTRON_RUN_AS_NODE) {
    console.error(
      "Unset ELECTRON_RUN_AS_NODE before starting desktop development.",
    );
    return 1;
  }
  console.log(
    "Starting server HTTP/queue/logs/web through composer dev, and desktop through bun run dev.",
  );
  console.log(
    `HTTP ${plan.urls.server} | Web Vite ${plan.urls.web} | Desktop Vite ${plan.urls.desktop}`,
  );
  console.log(
    "Existing cloud workspaces retain their server identity. Ctrl+C stops this stack; other running services are left alone.",
  );
  const result = await runDevStack(plan);
  if (!result.ok) {
    const first = result.exits[0];
    console.error(
      `Development stack stopped${first ? ` after ${first.command.name} exited (${first.exitCode})` : ""}. See the named process output above.`,
    );
  }
  return result.ok ? 0 : 1;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(
      error instanceof Error
        ? error.message
        : "Development stack could not start.",
    );
    process.exitCode = 1;
  }
}
