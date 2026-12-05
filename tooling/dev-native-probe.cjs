// Invoked only by dev:doctor --native through the installed Electron in Node mode.
// No application imports, userData, disk database, repair or GUI startup.
const path = require("node:path");
const { createRequire } = require("node:module");

if (!process.versions.electron || !process.argv[2]) {
  process.stdout.write(JSON.stringify({ ok: false, code: "runtime" }));
  process.exitCode = 1;
} else {
  let database;
  let stage = "load";
  const runtime = {
    electron: process.versions.electron,
    node: process.versions.node,
    modules: process.versions.modules,
  };
  try {
    const fromDesktop = createRequire(
      path.resolve(process.argv[2], "package.json"),
    );
    const Database = fromDesktop("better-sqlite3");
    database = new Database(":memory:");
    stage = "query";
    database.exec("CREATE TABLE doctor (value INTEGER NOT NULL)");
    database.prepare("INSERT INTO doctor VALUES (?)").run(7);
    if (
      database.prepare("SELECT value FROM doctor").get().value !== 7 ||
      database.pragma("quick_check", { simple: true }) !== "ok"
    )
      throw Error("Probe query failed");
    const sqlite = database
      .prepare("SELECT sqlite_version() AS version")
      .get().version;
    process.stdout.write(JSON.stringify({ ok: true, ...runtime, sqlite }));
  } catch (error) {
    const abi =
      /NODE_MODULE_VERSION|compiled against a different|incompatible architecture|wrong architecture/i.test(
        String(error?.message),
      );
    // Raw loader errors can contain paths or environment details; keep them out of the report.
    process.stdout.write(
      JSON.stringify({ ok: false, code: abi ? "abi" : stage, ...runtime }),
    );
    process.exitCode = 1;
  } finally {
    database?.close();
  }
}
