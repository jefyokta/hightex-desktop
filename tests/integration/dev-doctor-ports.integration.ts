// Explicit loopback probe check, separate from the offline unit suite.
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  checkLoopbackPort,
  collectDevChecks,
} from "../../tooling/dev-doctor.mjs";

if (process.argv.includes("--help")) {
  console.log(
    "Usage: bun tests/integration/dev-doctor-ports.integration.ts\nBriefly binds IPv4 loopback fixture ports; no application or HTTP server started.",
  );
  process.exit(0);
}
const artifacts = mkdtempSync(path.join(tmpdir(), "hightex-doctor-ports-"));
const report = {
  complete: false,
  checks: [] as string[],
  failure: undefined as string | undefined,
};
const save = () =>
  writeFileSync(
    path.join(artifacts, "doctor-ports.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const occupied = createServer(),
  nextOwner = createServer();
try {
  await new Promise<void>((resolve, reject) => {
    occupied.once("error", reject);
    occupied.listen(0, "127.0.0.1", resolve);
  });
  const address = occupied.address();
  assert.ok(address && typeof address !== "string");
  assert.equal((await checkLoopbackPort(address.port)).status, "warn");
  const collected = await collectDevChecks({
    desktop: "/missing/desktop",
    server: "/missing/server",
    ports: [address.port, address.port],
    command: () => ({ status: 0, stdout: "1.3.14" }),
    request: () => {
      throw Error("Unexpected HTTP request");
    },
  });
  assert.equal(
    collected.filter((check) => check.id === `port:${address.port}`).length,
    1,
  );
  assert.equal(
    collected.find((check) => check.id === `port:${address.port}`)?.status,
    "warn",
  );
  report.checks.push(
    "Occupied IPv4 port is reported without contacting its service; duplicate requests probe once",
  );
  save();
  await new Promise<void>((resolve) => occupied.close(() => resolve()));
  assert.equal((await checkLoopbackPort(address.port)).status, "ok");
  await new Promise<void>((resolve, reject) => {
    nextOwner.once("error", reject);
    nextOwner.listen(address.port, "127.0.0.1", resolve);
  });
  assert.equal(nextOwner.listening, true);
  report.checks.push(
    "A free port can be checked and immediately bound by the next owner; the probe retains no listener",
  );
  report.complete = true;
  save();
  console.log("PASS doctor loopback probes; artifacts:", artifacts);
} catch (error) {
  report.failure =
    error instanceof Error ? error.message : "Unexpected probe failure";
  save();
  console.error(report.failure);
  process.exitCode = 1;
} finally {
  for (const server of [occupied, nextOwner])
    if (server.listening)
      await new Promise<void>((resolve) => server.close(() => resolve()));
}
