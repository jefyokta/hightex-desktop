// Three isolated windows exercise the real MCP preload, HTTPS listener and document handoff.
const { app, BrowserWindow, ipcMain } = require("electron");
const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, writeFileSync } = require("node:fs");
const { join, dirname } = require("node:path");
const { createHash, randomBytes } = require("node:crypto");
const https = require("node:https");
const ts = require("typescript");
const root = mkdtempSync(join(require("node:os").tmpdir(), "hightex-mcp-approval-"));
app.setPath("userData", root);
app.disableHardwareAcceleration();
const deadline = setTimeout(() => app.exit(1), 30000);
const compile = file => ts.transpileModule(readFileSync(join(__dirname, "../..", file + ".ts"), "utf8"), {
  compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const preload = join(root, "preload.cjs");
writeFileSync(preload, '(function(exports){' + compile("electron/preload/writing") + '})({});');
const owners = new Map();
const runtime = { profile: { id: "test", type: "local" } };
let cloudToken;
let cloudStatus = 200;
const login = {
  canEncrypt: () => true,
  authorizedToken: () => cloudToken,
  getUser: () => ({ id: 7 }),
  rejected(token) {
    assert.equal(token, cloudToken);
    cloudToken = undefined;
    this.onCredentialsLost();
  },
};
const services = {
  electron: { ...require("electron"), app: { getPath: () => root, on: app.on.bind(app) },
    safeStorage: { encryptString: value => Buffer.from(value), decryptString: value => value.toString() } },
  "../utilities/ipc-main": { IPCMain: ipcMain },
  "../workspaces/runtime": { WorkspaceRuntime: runtime },
  "../../transports/account-transport": {
    async accountRequest(base, path, options) {
      assert.equal(base, runtime.serverUrl);
      assert.equal(path, "auth/confirm-password");
      assert.equal(options.headers.Authorization, "Bearer " + cloudToken);
      return { status: cloudStatus, ok: cloudStatus === 200, data: { verified: true, account: "7" } };
    },
  },
  "../service/session-service": { SessionService: login },
  "../windows/editor-window": { EditorWindow: {
    getFromWindow: win => owners.get(win),
    get: id => [...owners].find(([, item]) => item.document.id === id)?.[0],
  } },
};
function load(file) {
  const exports = {};
  const dependency = name => services[name] ?? (name.startsWith(".") ? load(join(dirname(file), name)) : require(name));
  new Function("exports", "require", compile(file))(exports, dependency);
  return exports;
}
async function create(id) {
  const win = new BrowserWindow({ show: false, webPreferences: { preload, backgroundThrottling: false } });
  if (id) owners.set(win, { document: { id } });
  await win.loadURL("data:text/html,<title>Fixture</title>");
  return (method, ...args) => win.webContents.executeJavaScript(
    'window.writing.' + method + '(...' + JSON.stringify(args) + ')');
}

async function run() {
  const settings = await create();
  const main = await create("main");
  const branch = await create("branch");
  load("electron/handlers/writing-handler").registerWriting({ window: BrowserWindow.getAllWindows().find(w => !owners.has(w)) }, 0);
  const defaults = (await settings("state")).settings;
  const probe = require("node:net").createServer();
  await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
  const httpsPort = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  await settings("update", { type: "configure", settings: { ...defaults, httpsPort, localHttps: true }, insecure: false });
  const password = randomBytes(20).toString("hex");
  await settings("update", { type: "password", previous: "", next: password, recover: false });
  const { url, session, token } = await main("start", "main", "readOnly");
  assert.equal(token, undefined);
  await assert.rejects(main("memory", session, "before authorization"));
  const ca = JSON.parse(readFileSync(join(root, ".hightex/mcp/test/tls.json"), "utf8")).authority;
  const send = (path, body, bearer) => new Promise((resolve, reject) => {
    const req = https.request(new URL(path, url), { family: 4, ca, method: body ? "POST" : "GET",
      headers: { "Content-Type": path === "/token" ? "application/x-www-form-urlencoded" : "application/json",
        ...(bearer && { Authorization: "Bearer " + bearer }) } }, res => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => resolve({ status: res.statusCode, location: res.headers.location, data }));
    });
    req.on("error", reject);
    req.end(body);
  });
  const redirect_uri = "http://127.0.0.1:9000/callback";
  const registration = await send("/register", JSON.stringify({ redirect_uris: [redirect_uri], client_name: "Fixture" }));
  const { client_id } = JSON.parse(registration.data);
  const code_verifier = randomBytes(32).toString("base64url");
  const params = { resource: url, redirect_uri, client_id, response_type: "code", state: "state",
    code_challenge_method: "S256", code_challenge: createHash("sha256").update(code_verifier).digest("base64url") };
  let sent = false;
  const consent = send("/authorize?" + new URLSearchParams(params)).then(r => { sent = true; return r; });
  let pending;
  for (let i = 0; !pending && i < 100; i++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    pending = (await main("state")).active.pending;
  }
  assert.equal(pending.ip, "127.0.0.1");
  const grant = { proof: password, mode: "workspace" };
  await assert.rejects(branch("decide", session, pending.request, grant));
  await assert.rejects(main("destination", session, pending.request, "branch"));
  await main("decide", session, pending.request, grant);
  await main("destination", session, pending.request, "branch");
  await assert.rejects(main("ready", session, pending.request, "main"));
  await assert.rejects(branch("ready", session, pending.request, "other"));
  assert.equal(sent, false);
  await branch("ready", session, pending.request, "main");
  const redirect = await consent;
  assert.equal(redirect.status, 302);
  const code = new URL(redirect.location).searchParams.get("code");
  const exchange = await send("/token", String(new URLSearchParams({
    grant_type: "authorization_code", code, code_verifier, resource: url, client_id, redirect_uri,
  })));
  assert.equal(exchange.status, 200);
  const bearer = JSON.parse(exchange.data).access_token;
  assert.equal((await send("/mcp", undefined, bearer)).status, 405);
  await assert.rejects(main("memory", session));
  await assert.rejects(settings("memory", session));
  await assert.rejects(branch("memory", session, "x".repeat(4001)));
  assert.equal(await branch("memory", session, "  Branch style  "), "Branch style");
  assert.equal(await branch("memory", session), "Branch style");
  await main("stop", session);
  const status = await settings("state");
  assert.equal(status.active.documentId, "branch");
  assert.equal(status.active.mode, "workspace");
  assert.equal(status.history[0].name, "Fixture");
  assert(!JSON.stringify(status).includes(bearer));
  await assert.rejects(settings("update", { type: "configure", settings: defaults, insecure: false }));
  await settings("update", { type: "password", next: "changed test password", previous: password, recover: false });
  assert.equal((await settings("state")).active, undefined);
  await assert.rejects(send("/mcp", undefined, bearer));
  await assert.rejects(branch("memory", session));
  const reopened = await branch("start", "branch");
  await branch("manual", reopened.session, "changed test password");
  assert.equal(await branch("memory", reopened.session), "Branch style");
  await branch("stop", reopened.session);
  const replacement = await main("start", "main");
  await main("manual", replacement.session, "changed test password");
  assert.equal(await main("memory", replacement.session), "");
  await main("memory", replacement.session, "Local style");
  await assert.rejects(settings("update", { type: "configure", settings: defaults, confirmed: session, insecure: false }));
  assert.equal((await settings("state")).active.session, replacement.session);
  runtime.onSwitch();
  assert.equal((await settings("state")).active, undefined);
  runtime.serverUrl = "https://cloud.invalid/api/";
  runtime.profile = { id: "cloud", type: "cloud", accountId: "7", serverUrl: runtime.serverUrl };
  cloudToken = randomBytes(16).toString("hex");
  const cloud = await main("start", "main");
  assert.equal((await settings("state")).history.length, 0);
  const manualToken = await main("manual", cloud.session, password);
  assert.equal(await main("memory", cloud.session), "");
  const useToken = () => fetch(cloud.url, { headers: { Authorization: "Bearer " + manualToken } });
  assert.equal((await useToken()).status, 405);
  cloudStatus = 401;
  await assert.rejects(settings("update", { type: "native", enabled: true, password }));
  assert.equal(cloudToken, undefined);
  assert.equal((await settings("state")).active, undefined);
  await assert.rejects(useToken());
  await assert.rejects(main("start", "main"));
  console.log("PASS: HTTPS approval, destination readiness, frame and document ownership, rotation, workspace switch and Cloud revocation.");
}

app.whenReady().then(run).then(() => { clearTimeout(deadline); app.exit(0); },
  error => { console.error(error); app.exit(1); });
