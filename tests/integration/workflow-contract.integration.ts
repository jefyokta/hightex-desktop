// Opt-in actual HTTP contracts against a spawned Laravel server with temporary SQLite/storage.
// bun run test:integration:workflow [--server-dir /absolute/path/hightex]
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { desktopRoot as root, workflowFixture } from "./workflow-fixture";
import { parseArgs } from "node:util";
import { zipSync } from "fflate";
import {
  CloudSyncClient,
  type CloudTransport,
} from "../../electron/clients/cloud-sync-client";
import { SubmissionClient } from "../../electron/clients/submission-client";
import { GuidanceClient } from "../../electron/clients/guidance-client";
import { Schema } from "../../src/utils/htx/schema";
import { contentFingerprint } from "../../src/utils/htx/content-fingerprint";
import type {
  GuidanceTarget,
  RevisionAnchor,
} from "../../shared/guidance-contract";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { "server-dir": { type: "string" }, help: { type: "boolean" } },
});
if (values.help) {
  console.log(
    "Usage: bun run test:integration:workflow [--server-dir <checkout>]\nStarts a temporary loopback Laravel server; never connects to an existing server or reads its .env.",
  );
  process.exit(0);
}
const serverDir = path.resolve(
  values["server-dir"] ?? path.join(root, "../hightex"),
);
const host = await workflowFixture(serverDir);
const { artifacts, origin, password } = host;
const report: {
  complete: boolean;
  steps: string[];
  requests: { method: string; path: string; status: number }[];
  failure?: string;
} = { complete: false, steps: [], requests: [] };
const save = () =>
  writeFileSync(
    path.join(artifacts, "workflow-contract.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
const step = (label: string) => {
  report.steps.push(label);
  save();
};
const deadline = setTimeout(() => {
  void host.stop().finally(() => {
    console.error("Workflow fixture deadline; artifacts:", artifacts);
    process.exit(1);
  });
}, 120000);
try {
  const fixture = host.initialize();
  await host.start();
  step(
    "Temporary SQLite/storage bootstrapped; no production config, queue worker, or mail transport used",
  );
  const request = async (
    endpoint: string,
    options: RequestInit = {},
    token?: string,
  ) => {
    assert.ok(
      endpoint.startsWith("/") && !endpoint.startsWith("//"),
      "Fixture endpoint must be relative",
    );
    const headers = new Headers(options.headers);
    headers.set("Accept", "application/json");
    if (token) headers.set("Authorization", "Bearer " + token);
    const response = await fetch(origin + "/api" + endpoint, {
      ...options,
      headers,
      redirect: "manual",
      signal: options.signal ?? AbortSignal.timeout(15000),
    });
    report.requests.push({
      method: options.method ?? "GET",
      path: endpoint,
      status: response.status,
    });
    const binary = /application\/(x-hightex|octet-stream)/i.test(
      response.headers.get("Content-Type") ?? "",
    );
    const text = binary || response.status === 204 ? "" : await response.text();
    return {
      ok: response.ok,
      status: response.status,
      headers: response.headers,
      data: binary
        ? new Uint8Array(await response.arrayBuffer())
        : text
          ? (JSON.parse(text) as unknown)
          : {},
    };
  };
  interface Login {
    token: string;
    user: { id: number; email: string };
  }
  const login = async (key: string) => {
    const actor = fixture.actors.find(
      (actor) => actor.email === `workflow-demo.${key}@example.test`,
    )!;
    assert.ok(actor, "Missing demo actor: " + key);
    const result = await request("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: actor.email, password }),
    });
    assert.equal(result.status, 200, "Demo login failed: " + key);
    const data = (result.data as { data: Login }).data;
    assert.equal(data.user.id, actor.id);
    assert.ok(data.token);
    return data;
  };
  assert.equal((await request("/me", {}, "invalid-fixture-token")).status, 401);
  const student = await login("student"),
    advisor = await login("advisor"),
    other = await login("other-advisor");
  for (const actor of [student, advisor, other])
    assert.equal((await request("/me", {}, actor.token)).status, 200);
  step(
    "Student, assigned advisor and other active advisor authenticate; invalid token rejected",
  );
  const actorTransport = (actor: Login) => ({
    session: () => ({
      serverUrl: origin + "/api/",
      accountId: String(actor.user.id),
      token: actor.token,
    }),
    request: (endpoint: string, options?: RequestInit) =>
      request(endpoint, options, actor.token),
  });
  const category = {
    ...fixture.category,
    chapters:
      typeof fixture.category.chapters === "string"
        ? JSON.parse(fixture.category.chapters)
        : fixture.category.chapters,
  } as Category;
  const document: HighTexDocument = {
    id: "workflow-local",
    title: "Workflow contract fixture",
    altTitle: "Workflow contract fixture",
    category: String(category.id),
    keywords: { indonesian: ["demo"], english: ["demo"] },
    config: {},
  };
  const archive = (text: string) => {
    const schema = new Schema();
    schema.writter.putManifest(schema.createManifest(document));
    schema.writter.putConfig({});
    schema.writter.putChapter("1", [
      {
        type: "paragraph",
        attrs: { id: "workflow-source" },
        content: [{ type: "text", text }],
      },
    ]);
    schema.writter.putReference([]);
    schema.writter.putVariables([]);
    schema.writter.putAliases([]);
    return zipSync(schema.writter.getEntries(), {
      mtime: new Date(1980, 0, 1),
    });
  };
  const makeCloud = () => {
    let bindings: Record<string, CloudBinding> = {};
    const transport: CloudTransport = {
      ...actorTransport(student),
      readBindings: () => bindings,
      writeBindings: (value) => {
        bindings = value;
      },
      category: async () => category,
      backup: async () => {
        throw Error("Unexpected replacement backup in isolated fixture");
      },
    };
    return new CloudSyncClient(transport);
  };
  const cloud = makeCloud(),
    second = makeCloud();
  const push = (
    client: CloudSyncClient,
    file: Uint8Array,
    serverDocumentId: string | null,
  ) =>
    client.push({
      sessionId: client.context().sessionId,
      document,
      file,
      message: "Workflow fixture",
      expectedServerDocumentId: serverDocumentId,
      expectedCloudSha256: null,
      replace: false,
    });
  assert.equal((await cloud.list(cloud.context().sessionId)).commits.length, 0);
  const firstBytes = archive("Original workflow source");
  const first = await push(cloud, firstBytes, null);
  assert.equal(first.status, "saved");
  assert.ok(first.status === "saved");
  assert.equal(first.changed, true);
  assert.equal(first.serverDocumentId, fixture.documentId);
  const pull = await second.pull({
    sessionId: second.context().sessionId,
    serverDocumentId: fixture.documentId,
  });
  assert.ok(pull.status === "downloaded");
  assert.equal(
    await contentFingerprint(pull.file),
    await contentFingerprint(firstBytes),
  );
  await second.accept({
    sessionId: second.context().sessionId,
    downloadId: pull.downloadId,
    localDocumentId: document.id,
  });
  const repeated = await push(cloud, firstBytes, fixture.documentId);
  assert.ok(repeated.status === "saved");
  assert.equal(repeated.changed, false);
  const changedBytes = archive("Updated workflow source");
  assert.ok(
    (await push(cloud, changedBytes, fixture.documentId)).status === "saved",
  );
  assert.equal(
    (await push(second, archive("Stale parallel draft"), fixture.documentId))
      .status,
    "conflict",
  );
  step(
    "Actual CloudSyncClient push/pull/fingerprint/unchanged/conflict contracts pass",
  );

  const submissions = new SubmissionClient(actorTransport(student));
  const studentContext = submissions.context();
  assert.ok(studentContext.ok);
  const recipients = await submissions.recipients({
    sessionId: studentContext.data.sessionId,
  });
  assert.ok(recipients.ok);
  assert.equal(recipients.data.items.length, 2);
  const created = await submissions.create({
    sessionId: studentContext.data.sessionId,
    documentId: fixture.documentId,
    recipientId: String(advisor.user.id),
  });
  assert.ok(created.ok);
  const baseTarget = {
    documentId: fixture.documentId,
    submissionId: created.data.id,
  };
  const file = await submissions.file({
    ...baseTarget,
    sessionId: studentContext.data.sessionId,
  });
  assert.ok(file.ok);
  assert.equal(
    file.data.sha256,
    createHash("sha256").update(changedBytes).digest("hex"),
  );
  const clients = [
    submissions,
    new SubmissionClient(actorTransport(advisor)),
    new SubmissionClient(actorTransport(other)),
  ];
  const revisionClients = clients.map(
    (client, index) =>
      new GuidanceClient(
        client,
        actorTransport([student, advisor, other][index]).request,
      ),
  );
  const target = (index: number): GuidanceTarget => {
    const context = clients[index].context();
    assert.ok(context.ok);
    return { ...baseTarget, sessionId: context.data.sessionId };
  };
  const deniedFile = await clients[2].file(target(2));
  assert.ok(!deniedFile.ok);
  assert.equal(deniedFile.error.code, "forbidden");
  const denied = await revisionClients[2].list(target(2));
  assert.ok(!denied.ok);
  assert.equal(denied.error.code, "forbidden");
  const anchor: RevisionAnchor = {
    snapshotSha256: file.data.sha256,
    chapterId: "1",
    path: [0],
    nodeId: "workflow-source",
    quote: "Updated workflow source",
  };
  const instruction = {
    ...target(1),
    id: randomUUID(),
    instruction: "Perjelas metode penelitian.",
    anchor,
  };
  const revision = await revisionClients[1].create(instruction);
  assert.ok(revision.ok);
  assert.equal(revision.data.items.length, 1);
  const again = await revisionClients[1].create(instruction);
  assert.ok(again.ok);
  assert.equal(again.data.items.length, 1);
  assert.equal(again.data.items[0].events.length, 1);
  const progress = {
    ...target(0),
    revisionId: instruction.id,
    requestId: randomUUID(),
    version: 1,
    action: "in_progress" as const,
  };
  const started = await revisionClients[0].update(progress);
  assert.ok(started.ok);
  assert.equal(started.data.items[0].version, 2);
  const duplicate = await revisionClients[0].update(progress);
  assert.ok(duplicate.ok);
  assert.equal(duplicate.data.items[0].version, 2);
  const stale = await revisionClients[0].update({
    ...progress,
    requestId: randomUUID(),
    action: "ready",
  });
  assert.ok(!stale.ok);
  assert.equal(stale.error.code, "state_changed");
  const readyRevision = await revisionClients[0].update({
    ...progress,
    requestId: randomUUID(),
    version: 2,
    action: "ready",
  });
  assert.ok(readyRevision.ok);
  const resolved = await revisionClients[1].update({
    ...target(1),
    revisionId: instruction.id,
    requestId: randomUUID(),
    version: 3,
    action: "resolved",
  });
  assert.ok(resolved.ok);
  assert.equal(resolved.data.items[0].status, "resolved");
  assert.deepEqual(resolved.data.items[0].anchor, anchor);
  step(
    "Submission snapshot identity and recipient isolation pass; actual GuidanceClient create/update retries and version conflict pass",
  );
  const logout = await request("/logout", { method: "DELETE" }, student.token);
  assert.equal(logout.status, 200);
  assert.equal((await request("/me", {}, student.token)).status, 401);
  step("Logout revokes the authenticated API token");
  report.complete = true;
  save();
  console.log("PASS workflow HTTP contract; artifacts:", artifacts);
} catch (error) {
  report.failure =
    error instanceof Error ? error.message : "Unexpected workflow failure";
  save();
  console.error(
    "FAIL workflow HTTP contract:",
    report.failure,
    "Artifacts:",
    artifacts,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await host.stop();
}
