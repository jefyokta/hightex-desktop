// Real nested concurrently lifecycle with temporary Node services, never the app/database/queue.
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  openSync,
  closeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { spawn, type ChildProcess } from "node:child_process";
import { checkLoopbackPort } from "../../tooling/dev-doctor.mjs";

const desktop = path.resolve(import.meta.dir, "../.."),
  server = path.resolve(desktop, "../hightex");
const requireServer = createRequire(path.join(server, "package.json"));
const parse = requireServer("shell-quote").parse as (value: string) => string[];
const composer = JSON.parse(
  readFileSync(path.join(server, "composer.json"), "utf8"),
);
const command = composer.scripts.dev.find((value: string) =>
  value.includes("npx concurrently"),
);
const tokens = parse(command);
assert.equal(tokens[0], "npx");
assert.equal(tokens[1], "concurrently");
assert.ok(tokens.includes("--kill-others"));
assert.equal(tokens[tokens.indexOf("--success") + 1], "first");
assert.ok(
  tokens.some((value) =>
    value.includes("php artisan serve --host=127.0.0.1 --port=8000"),
  ),
);
const innerArgs = tokens.slice(2).map((value) => {
  if (value.includes("php artisan serve")) return "node service.mjs http";
  if (value.includes("php artisan queue:listen"))
    return "node service.mjs queue";
  if (value.includes("php artisan pail")) return "node service.mjs logs";
  if (value.includes("npm run dev")) return "node service.mjs web";
  return value;
});
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-dev-stack-"));
const report = {
  complete: false,
  steps: [] as string[],
  failure: undefined as string | undefined,
  platform: process.platform,
  arch: process.arch,
  bun: Bun.version,
  nativeRuntime: undefined as unknown,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "dev-stack.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const until = async (
  predicate: () => boolean | Promise<boolean>,
  label: string,
) => {
  const deadline = Date.now() + 9000;
  while (!(await predicate())) {
    if (Date.now() > deadline) throw Error("Timed out: " + label);
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
let active: ChildProcess | undefined;
const owned = new Set<number>();
try {
  for (const scenario of [
    "desktop-failure",
    "server-failure",
    "clean-exit",
    "interrupt",
  ]) {
    const directory = path.join(
      artifacts,
      "fixture space $(literal)",
      scenario,
    );
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      path.join(directory, "leaf.mjs"),
      `import{writeFileSync}from'node:fs';writeFileSync('queue.leaf.json',JSON.stringify({pid:process.pid}));setInterval(()=>{},1000);`,
    );
    writeFileSync(
      path.join(directory, "service.mjs"),
      `import{writeFileSync,existsSync,readFileSync}from'node:fs';import{createServer}from'node:net';import{spawn}from'node:child_process';
const name=process.argv[2];if(name==='queue')spawn(process.execPath,['leaf.mjs'],{stdio:'ignore'});
const listener=createServer();listener.listen(0,'127.0.0.1',()=>writeFileSync(name+'.json',JSON.stringify({pid:process.pid,port:listener.address().port})));
setInterval(()=>{if(existsSync('stop-'+name))process.exit(Number(readFileSync('stop-'+name,'utf8')))},30);`,
    );
    const concurrentlyCLI = path.join(
      path.dirname(requireServer.resolve("concurrently/package.json")),
      "dist/bin/concurrently.js",
    );
    writeFileSync(
      path.join(directory, "inner.mjs"),
      `import{spawn}from'node:child_process';const child=spawn(process.execPath,${JSON.stringify([concurrentlyCLI, ...innerArgs])},{stdio:'inherit'});child.on('exit',code=>{process.exitCode=code??1});`,
    );
    writeFileSync(
      path.join(directory, "runner.mjs"),
      `import{writeFileSync}from'node:fs';import{runDevStack}from${JSON.stringify(pathToFileURL(path.join(desktop, "tooling/dev-stack.mjs")).href)};
const outcome=await runDevStack({server:${JSON.stringify(server)},commands:[{name:'server',command:'node inner.mjs',cwd:process.cwd()},{name:'desktop',command:'node service.mjs desktop',cwd:process.cwd()}]});
writeFileSync('outcome.json',JSON.stringify({ok:outcome.ok,exits:outcome.exits.map(({command,exitCode})=>({name:command.name,exitCode})),runtime:process.versions}));process.exitCode=outcome.ok?0:1;`,
    );
    const log = openSync(path.join(directory, "processes.log"), "w");
    active = spawn("node", [path.join(directory, "runner.mjs")], {
      cwd: directory,
      stdio: ["ignore", log, log],
    });
    closeSync(log);
    await until(
      () =>
        ["http", "queue", "logs", "web", "desktop", "queue.leaf"].every(
          (name) => existsSync(path.join(directory, name + ".json")),
        ),
      "all services ready: " + scenario,
    );
    const services = [
      "http",
      "queue",
      "logs",
      "web",
      "desktop",
      "queue.leaf",
    ].map(
      (name) =>
        JSON.parse(
          readFileSync(path.join(directory, name + ".json"), "utf8"),
        ) as { pid: number; port?: number },
    );
    services.forEach((service) => owned.add(service.pid));
    if (scenario === "interrupt") active.kill("SIGINT");
    else
      writeFileSync(
        path.join(
          directory,
          "stop-" + (scenario === "server-failure" ? "http" : "desktop"),
        ),
        scenario === "clean-exit" ? "0" : "7",
      );
    await until(
      () => active!.exitCode !== null || active!.signalCode !== null,
      "outer launcher exit: " + scenario,
    );
    assert.equal(
      active.exitCode,
      ["clean-exit", "interrupt"].includes(scenario) ? 0 : 1,
    );
    const outcome = JSON.parse(
      readFileSync(path.join(directory, "outcome.json"), "utf8"),
    );
    report.nativeRuntime = {
      node: outcome.runtime.node,
      uv: outcome.runtime.uv,
    };
    await until(
      () => services.every((service) => !alive(service.pid)),
      "owned services and queue descendant stopped: " + scenario,
    );
    for (const service of services)
      if (service.port)
        assert.equal((await checkLoopbackPort(service.port)).status, "ok");
    services.forEach((service) => owned.delete(service.pid));
    active = undefined;
    report.steps.push(
      `${scenario}: actual nested runner stopped surviving services and the queue descendant, released all fixture ports and returned the expected status`,
    );
    save();
  }
  report.complete = true;
  save();
  console.log("PASS development stack lifecycle; artifacts:", artifacts);
} catch (error) {
  report.failure =
    error instanceof Error ? error.message : "Unknown stack fixture failure";
  save();
  console.error(
    "FAIL development stack lifecycle:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  active?.kill("SIGTERM");
  // Only fixture PIDs recorded from this run; never search for or stop application processes.
  for (const pid of owned)
    if (alive(pid)) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
}
