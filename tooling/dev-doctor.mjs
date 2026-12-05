import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** A momentary IPv4 loopback bind, never a reservation for a later server. */
export function checkLoopbackPort(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    return Promise.resolve({
      status: "fail",
      message: "Use an integer port between 1 and 65535.",
    });
  return new Promise((resolve) => {
    const server = createServer();
    const timer = setTimeout(() => {
      server.close();
      resolve({
        status: "fail",
        message: "Port check timed out; inspect local networking permissions.",
      });
    }, 2000);
    const failed = (error) => {
      clearTimeout(timer);
      resolve(
        error.code === "EADDRINUSE"
          ? {
              status: "warn",
              message:
                "127.0.0.1 is already using this port. If that is the intended service, keep it; otherwise choose a different port.",
            }
          : {
              status: "fail",
              message:
                "Could not bind IPv4 loopback; inspect local networking permissions.",
            },
      );
    };
    server.once("error", failed);
    try {
      server.listen({ host: "127.0.0.1", port, exclusive: true }, () => {
        clearTimeout(timer);
        server.close(() =>
          resolve({
            status: "ok",
            message:
              "IPv4 loopback bind succeeded and was closed. The port is not reserved.",
          }),
        );
      });
    } catch (error) {
      failed(error);
    }
  });
}

/** Inspect prerequisites only. Never import the application, load secrets, or repair files. */
export async function collectDevChecks({
  desktop = root,
  server = path.resolve(desktop, "../hightex"),
  serverUrl,
  native = false,
  ports = [],
  command = (program, args, options = {}) =>
    spawnSync(program, args, {
      encoding: "utf8",
      timeout: 4000,
      windowsHide: true,
      ...options,
    }),
  request = fetch,
} = {}) {
  const checks = [];
  const add = (id, status, message) => checks.push({ id, status, message });
  const runtime = (id, program, pattern, fix) => {
    const result = command(program, ["--version"]);
    const version =
      result.status === 0 && pattern.exec(String(result.stdout))?.[1];
    add(id, version ? "ok" : "fail", version ? `Detected ${version}` : fix);
  };
  add(
    "node",
    "ok",
    `Detected ${process.versions.node}; release CI uses Node 24.`,
  );
  runtime(
    "bun",
    "bun",
    /(\d+\.\d+\.\d+)/,
    "Install Bun, then run bun install --frozen-lockfile in the desktop repository.",
  );
  for (const file of [
    "package.json",
    "bun.lock",
    "node_modules/vite/package.json",
    "node_modules/@hightex/importer/package.json",
  ])
    add(
      `desktop:${file}`,
      existsSync(path.join(desktop, file)) ? "ok" : "fail",
      existsSync(path.join(desktop, file))
        ? "Present"
        : "Missing; restore the checkout or install locked desktop dependencies.",
    );
  const electronDir = path.join(desktop, "node_modules/electron");
  let electronBinary;
  try {
    const relative = readFileSync(
      path.join(electronDir, "path.txt"),
      "utf8",
    ).trim();
    const binary = path.join(electronDir, "dist", relative);
    if (relative && existsSync(binary)) electronBinary = binary;
  } catch {
    /* A missing installation is reported below; no installer is invoked. */
  }
  add(
    "electron-binary",
    electronBinary ? "ok" : "fail",
    electronBinary
      ? "Installed executable found; no GUI launched."
      : "Electron executable missing. Reinstall desktop dependencies with install scripts enabled.",
  );
  const sqlite = existsSync(
    path.join(
      desktop,
      "node_modules/better-sqlite3/build/Release/better_sqlite3.node",
    ),
  );
  add(
    "sqlite-native",
    sqlite ? "warn" : "fail",
    sqlite
      ? "Native artifact found; Electron ABI compatibility requires an isolated native fixture."
      : "Native artifact missing. Rebuild for the installed Electron with bunx electron-builder install-app-deps.",
  );
  if (native) {
    if (!electronBinary)
      add(
        "sqlite-electron",
        "fail",
        "Install the Electron executable before running --native. No probe was started.",
      );
    else {
      const probe = path.join(
        path.dirname(fileURLToPath(import.meta.url)),
        "dev-native-probe.cjs",
      );
      const result = command(electronBinary, [probe, desktop], {
        cwd: desktop,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
        timeout: 8000,
        maxBuffer: 65536,
      });
      let data;
      try {
        data = JSON.parse(String(result.stdout));
      } catch {
        /* A failed host runtime is reported without dumping its output. */
      }
      const version = (value) =>
        typeof value === "string" && /^\d+\.\d+\.\d+$/.test(value);
      if (
        result.status === 0 &&
        data?.ok === true &&
        version(data.electron) &&
        version(data.node) &&
        version(data.sqlite) &&
        /^\d+$/.test(String(data.modules))
      ) {
        checks.find((check) => check.id === "sqlite-native").status = "ok";
        checks.find((check) => check.id === "sqlite-native").message =
          "Loaded and queried by the installed Electron; artifact presence alone was not used as proof.";
        add(
          "sqlite-electron",
          "ok",
          `Electron ${data.electron}, Node ${data.node}, ABI ${data.modules}, SQLite ${data.sqlite}: in-memory insert/read and quick_check passed; no application database opened.`,
        );
      } else {
        const fix =
          data?.code === "abi"
            ? "Native ABI/architecture mismatch. Run bunx electron-builder install-app-deps explicitly, then repeat --native."
            : data?.code === "load"
              ? "Electron could not load/open better-sqlite3. Check the installed native dependency, then repeat --native."
              : data?.code === "query"
                ? "The in-memory SQLite query failed. Inspect the native dependency before starting the application."
                : "The Electron probe did not complete. Check executable permissions, Electron Node-mode availability and host restrictions; no ABI result was established.";
        add("sqlite-electron", "fail", fix);
      }
    }
  }
  if (process.env.ELECTRON_RUN_AS_NODE)
    add(
      "electron-environment",
      "warn",
      "ELECTRON_RUN_AS_NODE is set. Unset it for GUI development or use env -u ELECTRON_RUN_AS_NODE for native fixtures.",
    );
  add(
    "desktop-config",
    "info",
    "LOCAL_SERVER defaults to http://127.0.0.1:8000 in development. Existing cloud workspaces retain their server identity. No .env contents were read.",
  );

  if (
    existsSync(path.join(server, "artisan")) &&
    existsSync(path.join(server, "composer.json"))
  ) {
    runtime(
      "php",
      "php",
      /PHP (\d+\.\d+\.\d+)/,
      "Install PHP satisfying composer.lock; run composer check-platform-reqs to check extensions and transitive constraints.",
    );
    runtime(
      "composer",
      "composer",
      /Composer version (\d+\.\d+\.\d+)/,
      "Install Composer, then install server dependencies from composer.lock.",
    );
    for (const file of [
      "composer.lock",
      "vendor/autoload.php",
      "node_modules/vite/package.json",
      ".env",
    ])
      add(
        `server:${file}`,
        existsSync(path.join(server, file)) ? "ok" : "fail",
        existsSync(path.join(server, file))
          ? "Present; contents not loaded."
          : "Missing; follow CONTRIBUTING.md#local-development for isolated server setup.",
      );
    add(
      "server-platform",
      "info",
      "PHP presence does not prove extension/version compatibility. Run composer check-platform-reqs in the server checkout.",
    );
  } else
    add(
      "server-checkout",
      "warn",
      "Sibling server checkout not found. Use --server-dir <path> if cloud/web development is needed. Local editing can run independently.",
    );

  if (serverUrl !== undefined) {
    let url;
    try {
      url = new URL(serverUrl);
    } catch {
      /* Invalid URLs never reach fetch. */
    }
    if (
      !url ||
      !["http:", "https:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !["", "/"].includes(url.pathname)
    ) {
      add(
        "server-health",
        "fail",
        "Use a loopback HTTP(S) origin without credentials, path, query, or fragment, such as http://127.0.0.1:8000.",
      );
    } else {
      try {
        const response = await request(new URL("/up", url), {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(4000),
        });
        await response.body?.cancel();
        add(
          "server-health",
          response.status === 200 ? "ok" : "fail",
          `GET /up returned HTTP ${response.status}. This checks reachability only; not database, queue, auth, or sync.`,
        );
      } catch {
        add(
          "server-health",
          "fail",
          "Local GET /up failed or timed out. Start the intended local server and check its port/TLS configuration.",
        );
      }
    }
  } else
    add(
      "server-health",
      "info",
      ports.length
        ? "HTTP health request skipped. The requested port checks only test a momentary bind, not server health."
        : "Network check skipped. Opt in with --server-url http://127.0.0.1:8000; no ports were opened or application processes started.",
    );
  for (const port of [...new Set(ports)]) {
    const check = await checkLoopbackPort(port);
    add(`port:${port}`, check.status, check.message);
  }
  return checks;
}

async function main(args) {
  if (args.includes("--help")) {
    console.log(
      "Usage: bun run dev:doctor [--json] [--server-dir <path>] [--server-url <loopback-origin>] [--native] [--ports <comma-separated-ports>]\nDefault: inspect prerequisites only. --native runs installed Electron in Node mode with in-memory SQLite. --ports briefly binds/closes IPv4 loopback. No GUI, repair, credentials or .env contents.",
    );
    return;
  }
  const options = {};
  let json = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--json") json = true;
    else if (arg === "--native") options.native = true;
    else if (
      arg === "--ports" &&
      args[index + 1] &&
      /^\d+(,\d+)*$/.test(args[index + 1])
    ) {
      const ports = args[++index].split(",").map(Number);
      if (
        ports.some(
          (port) => !Number.isInteger(port) || port < 1 || port > 65535,
        )
      ) {
        console.error(
          "Invalid ports. Use comma-separated integers from 1 to 65535.",
        );
        process.exitCode = 2;
        return;
      }
      options.ports = ports;
    } else if (
      (arg === "--server-dir" || arg === "--server-url") &&
      args[index + 1] &&
      !args[index + 1].startsWith("--")
    ) {
      options[arg === "--server-dir" ? "server" : "serverUrl"] = args[++index];
    } else {
      console.error("Invalid arguments. Run bun run dev:doctor --help.");
      process.exitCode = 2;
      return;
    }
  }
  const checks = await collectDevChecks(options);
  const failed = checks.some((check) => check.status === "fail");
  if (json) console.log(JSON.stringify({ ok: !failed, checks }, null, 2));
  else
    for (const check of checks)
      console.log(
        `[${check.status.toUpperCase()}] ${check.id}: ${check.message}`,
      );
  process.exitCode = failed ? 1 : 0;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main(process.argv.slice(2));
