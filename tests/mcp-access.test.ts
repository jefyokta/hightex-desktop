import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash, randomBytes } from "node:crypto";
import { McpStorage, McpAccessHistory } from "../electron/server/mcp/storage";
import { McpOwnerVerification, confirmCloud } from "../electron/server/mcp/owner";
import { McpCertificates } from "../electron/server/mcp/certificates";
import { McpSessionManager } from "../electron/server/mcp/session";
import { McpNetwork } from "../electron/server/mcp/network";
import { WritingServer } from "../electron/server/writing-server";
import { defaults, endpoint, privateIPv4, type Approval } from "../shared/mcp";

const dir = mkdtempSync(join(tmpdir(), "hightex-mcp-"));
const store = new McpStorage(dir);

test("local verifier, OS enrollment, password change and one-time recovery stay workspace-local", async () => {
  let supported = true;
  const owner = new McpOwnerVerification(store, async () => supported);
  const old = "first passphrase";
  const code = await owner.change("", old, false);
  const saved = readFileSync(join(dir, "owner.json"), "utf8");
  expect(saved).not.toContain(old);
  expect(saved).not.toContain(code);
  expect(new McpOwnerVerification(new McpStorage(join(dir, "other")), async () => true).configured).toBeFalse();
  await expect(owner.verify(true)).rejects.toThrow("cancelled");
  await expect(owner.setNative("wrong", true)).rejects.toThrow("wrong");
  await owner.setNative(old, true);
  await owner.verify(true);
  supported = false;
  await expect(owner.verify(true)).rejects.toThrow("cancelled");
  await owner.verify(old);
  await owner.change(code, "recovered", true);
  expect(owner.native).toBeFalse();
  await expect(owner.change(code, "replayed", true)).rejects.toThrow("wrong");
  const reopened = new McpOwnerVerification(store, async () => false);
  await reopened.change("recovered", "final password", false);
  await reopened.verify("final password");
  for (let i = 0; i < 5; ++i) await expect(reopened.verify(old)).rejects.toThrow("wrong");
  await expect(reopened.verify("final password")).rejects.toThrow("limited");
}, 20000);

test("cloud confirmation refuses HTTP, incorrect account, offline and old servers without saving credentials", async () => {
  const original = globalThis.fetch;
  const check = () => confirmCloud("https://host.invalid/api/", "7", "token", "secret");
  try {
    await expect(confirmCloud("http://host.invalid/", "7", "token", "secret")).rejects.toThrow("httpsRequired");
    for (const [status, reason] of [[0, "offline"], [401, "expired"], [404, "outdated"], [422, "wrong"], [429, "limited"], [200, "outdated"]] as const) {
      globalThis.fetch = (async () => {
        if (!status) throw Error();
        return Response.json({ verified: true, account: "6" }, { status });
      }) as typeof fetch;
      await expect(check()).rejects.toThrow(reason);
    }
    globalThis.fetch = (async (url, init) => {
      expect(String(url)).toBe("https://host.invalid/api/auth/confirm-password");
      expect(init?.redirect).toBe("error");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token");
      return Response.json({ verified: true, account: "7" });
    }) as typeof fetch;
    const storage = new McpStorage(join(dir, "cloud"));
    const cloud = new McpOwnerVerification(storage, async () => true, check, "device-7.json");
    await cloud.setNative("secret", true);
    globalThis.fetch = (async () => { throw Error(); }) as typeof fetch;
    await cloud.verify(true);
    expect(storage.read("device-7.json")).toEqual({ native: true });
    const other = new McpOwnerVerification(storage, async () => true, check, "device-8.json");
    await expect(other.verify(true)).rejects.toThrow("cancelled");
    await expect(other.setNative("secret", true)).rejects.toThrow("offline");
    expect(storage.read("device-8.json")).toBeUndefined();
  } finally { globalThis.fetch = original; }
});

test("private interface selection, idle and maximum lifetime, reconnect and history retention", () => {
  for (const ip of ["192.168.1.2", "172.31.0.1", "10.1.1.2"]) expect(privateIPv4(ip)).toBeTrue();
  for (const ip of ["172.32.0.1", "127.0.0.1", "192.168.0.256", "8.8.8.8", "0.0.0.0"]) expect(privateIPv4(ip)).toBeFalse();
  const lan = { name: "en0", ip: "192.168.1.2" };
  const network = new McpNetwork(() => ({ en0: [{ family: "IPv4", internal: false, address: lan.ip,
    netmask: "255.255.255.0", mac: "00:00:00:00:00:00", cidr: lan.ip + "/24" }] }));
  expect(network.matches(lan)).toBeTrue();
  expect(network.matches({ ...lan, name: "en1" })).toBeFalse();
  expect(network.matches({ ...lan, ip: "192.168.1.3" })).toBeFalse();
  const peer = { name: "Fixture", kind: "manual" as const, os: "", ip: "" };
  const history = new McpAccessHistory(store);
  for (let i = 0; i < 102; i++) history.record({ ...peer, at: Date.now() - i, mode: "readOnly", result: "connected", url: endpoint(defaults) });
  expect(history.entries()).toHaveLength(100);
  history.clear();
  history.record({ ...peer, at: 1, mode: "readOnly", url: endpoint(defaults), result: "denied" });
  expect(history.entries()).toHaveLength(0);
  const now = Date.now;
  try {
    for (const limit of [15, 30, 480]) {
      let time = now();
      Date.now = () => time;
      const access = new McpSessionManager("readOnly", { ...defaults, lan, lanHttps: limit !== 15 },
        () => {}, () => access.close("expired"), () => true);
      const header = "Bearer " + access.issue({ ...peer });
      const reconnect = () => access.authenticate(header, lan.ip, "Linux", false);
      expect(reconnect()).toBeTrue();
      expect(access.authenticate(header, "192.168.1.3", "", false)).toBeFalse();
      if (limit === 480) for (let i = 0; i < 23; i++) { time += 1200000; expect(reconnect()).toBeTrue(); }
      time += (limit === 480 ? 20 : limit) * 60000;
      expect(reconnect()).toBeFalse();
      expect(access.peer).toBeUndefined();
    }
  } finally { Date.now = now; }
});

test("HTTPS metadata, DCR, consent, S256 exchange, resource binding and single-use codes", async () => {
  const vault = { encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() };
  const certs = new McpCertificates(store, () => vault);
  const tls = await certs.load("localhost");
  expect(certs.publicPem()).not.toContain("PRIVATE");
  const imported = new McpCertificates(new McpStorage(join(dir, "import")), () => vault);
  imported.import(tls.cert, tls.key, "localhost");
  expect((await imported.load("localhost")).cert.trim()).toBe(tls.cert.trim());
  expect(() => imported.import(tls.cert, "invalid key", "localhost")).toThrow("badCertificate");
  await expect(certs.load("192.168.1.5")).rejects.toThrow("badCertificate");
  const server = new WritingServer();
  let pending: Approval | undefined;
  try {
    const info = await server.start(async () => ({ result: {} }), 0, "readOnly",
      { settings: { ...defaults, localHttps: true, httpsPort: 0 }, tls, approval: data => { pending = data; } });
    expect(info).not.toHaveProperty("token");
    const origin = new URL(info.url).origin;
    const send = (path: string, payload?: string, trusted = true, headers = {}) =>
      fetch(origin + path, { tls: trusted ? { ca: certs.publicPem() } : undefined, redirect: "manual",
        method: payload ? "POST" : "GET", body: payload, headers: { "Content-Type": path === "/register" ? "application/json" :
          "application/x-www-form-urlencoded", ...headers } }).then(async response =>
            ({ status: response.status, location: response.headers.get("Location"), text: await response.text() }));
    await expect(send("/mcp", undefined, false)).rejects.toThrow();
    expect((await send("/mcp")).status).toBe(401);
    expect((await send("/mcp", undefined, true, { Origin: "https://foreign.test" })).status).toBe(403);
    expect((await send("/mcp", undefined, true, { Host: "foreign.test" })).status).toBe(403);
    expect(JSON.parse((await send("/.well-known/oauth-protected-resource/mcp")).text).resource).toBe(info.url);
    expect(JSON.parse((await send("/.well-known/oauth-authorization-server")).text).issuer).toBe(origin);
    const redirect_uri = "http://127.0.0.1:1234/callback";
    expect((await send("/register", JSON.stringify({ redirect_uris: ["http://example.org"] }))).status).toBe(400);
    const client_id = JSON.parse((await send("/register", JSON.stringify({ redirect_uris: [redirect_uri], client_name: "Example" }))).text).client_id;
    const verifier = randomBytes(32).toString("base64url");
    const params = { resource: info.url, client_id, redirect_uri, response_type: "code", state: "xyz",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" };
    const authorize = (other = {}) => send("/authorize?" + new URLSearchParams({ ...params, ...other }));
    expect((await authorize({ redirect_uri: "https://wrong.test" })).status).toBe(400);
    expect(pending).toBeUndefined();
    const approve = async (grant: boolean) => {
      const result = authorize();
      for (let i = 0; i < 100 && !pending; i++) await Bun.sleep(5);
      expect(pending?.name).toBe("Example");
      expect(() => server.auth.manual()).toThrow();
      if (!grant) expect((await authorize()).status).toBe(409);
      server.auth.decide(pending!.request, grant);
      const response = await result;
      expect(response.status).toBe(302);
      const query = new URL(response.location!).searchParams;
      expect(query.get("state")).toBe("xyz");
      if (!grant) expect(query.get("error")).toBe("access_denied");
      return query.get("code")!;
    };
    const exchange = (code: string, code_verifier = verifier, resource = info.url) =>
      send("/token", String(new URLSearchParams({ grant_type: "authorization_code", client_id, redirect_uri, code_verifier, code, resource })));
    await approve(false);
    const bad = await approve(true);
    expect((await exchange(bad, "x".repeat(43))).status).toBe(400);
    expect((await exchange(bad)).status).toBe(400);
    const code = await approve(true);
    expect((await exchange(code, verifier, origin)).status).toBe(400);
    const result = await exchange(code);
    expect(result.status).toBe(200);
    expect(JSON.parse(result.text).expires_in).toBeGreaterThan(defaults.idleMinutes * 60);
    expect(JSON.parse(result.text).expires_in).toBeLessThanOrEqual(defaults.maxMinutes * 60);
    const headers = { Authorization: "Bearer " + JSON.parse(result.text).access_token };
    expect((await exchange(code)).status).toBe(400);
    expect((await send("/mcp", undefined, true, headers)).status).not.toBe(401);
    expect((await fetch(server.agentUrl, { headers })).status).toBe(401);
  } finally { server.stop(); }
}, 15000);

test("MCP SDK discovers HTTPS and completes a public-client authorization", async () => {
  const { auth } = await import("@modelcontextprotocol/client");
  const vault = { encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() };
  const certs = new McpCertificates(new McpStorage(join(dir, "sdk")), () => vault);
  const tls = await certs.load("localhost");
  const server = new WritingServer();
  const redirectUrl = "http://localhost:4321/return";
  let client: import("@modelcontextprotocol/client").StoredOAuthClientInformation | undefined;
  let tokens: import("@modelcontextprotocol/client").StoredOAuthTokens | undefined;
  let discovery: import("@modelcontextprotocol/client").OAuthDiscoveryState | undefined;
  let verifier = "", authorizationUrl: URL;
  const provider: import("@modelcontextprotocol/client").OAuthClientProvider = {
    redirectUrl,
    state: () => "testing",
    discoveryState: () => discovery, saveDiscoveryState: value => { discovery = value; },
    clientMetadata: { redirect_uris: [redirectUrl], client_name: "SDK", token_endpoint_auth_method: "none" },
    clientInformation: () => client, saveClientInformation: info => { client = info; },
    tokens: () => tokens, saveTokens: info => { tokens = info; },
    codeVerifier: () => verifier, saveCodeVerifier: value => { verifier = value; },
    redirectToAuthorization: url => { authorizationUrl = url; },
  };
  try {
    const { url } = await server.start(async () => ({ result: {} }), 0, "readOnly", {
      settings: { ...defaults, localHttps: true, httpsPort: 0 }, tls,
      approval: data => { if (data) queueMicrotask(() => server.auth.decide(data.request, true)); },
    });
    const fetchFn = (input: string | URL | Request, init?: RequestInit) => fetch(input, { ...init, tls: { ca: certs.publicPem() } });
    const options = { serverUrl: url, fetchFn, scope: "mcp" };
    expect(await auth(provider, options)).toBe("REDIRECT");
    const response = await fetchFn(authorizationUrl!, { redirect: "manual" });
    const redirect = new URL(response.headers.get("location")!);
    expect(redirect.searchParams.get("state")).toBe("testing");
    expect(await auth(provider, { ...options, authorizationCode: redirect.searchParams.get("code")!,
      iss: redirect.searchParams.get("iss")! })).toBe("AUTHORIZED");
    expect(server.access.accepts("Bearer " + tokens!.access_token)).toBeTrue();
  } finally { server.stop(); }
});

test("Copilot loopback discovery, dynamic callback, consent and re-login with a saved registration", async () => {
  const storage = new McpStorage(join(dir, "copilot"));
  let port = 0, client_id = "", previous = "";
  for (let i = 0; i < 2; i++) {
    const server = new WritingServer();
    let prompts = 0;
    try {
      const { url } = await server.start(async () => ({ result: {} }), port, "readOnly", {
        registrations: storage, approval: data => {
          if (!data) return;
          prompts++;
          queueMicrotask(() => server.auth.decide(data.request, true));
        },
      });
      const { origin } = new URL(url);
      port = Number(new URL(url).port);
      const challenge = await fetch(url, { headers: previous ? { Authorization: "Bearer " + previous } : {} });
      expect(challenge.status).toBe(401);
      expect(challenge.headers.get("www-authenticate")).toContain(origin + "/.well-known/oauth-protected-resource/mcp");
      const resource = await (await fetch(origin + "/.well-known/oauth-protected-resource/mcp")).json();
      expect(resource.resource).toBe(url);
      const metadata = await (await fetch(origin + "/.well-known/oauth-authorization-server")).json();
      if (!i) {
        const registered = await fetch(metadata.registration_endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ client_name: "Visual Studio Code", token_endpoint_auth_method: "none",
            grant_types: ["authorization_code"], response_types: ["code"],
            redirect_uris: ["https://insiders.vscode.dev/redirect", "https://vscode.dev/redirect",
              "http://127.0.0.1/", "http://127.0.0.1:33418/"] }),
        });
        expect(registered.status).toBe(201);
        client_id = (await registered.json()).client_id;
      }
      const code_verifier = randomBytes(32).toString("base64url");
      const redirect_uri = "http://127.0.0.1:" + (33418 + i) + "/";
      const params = { response_type: "code", client_id, resource: url, state: "copilot", scope: "mcp",
        code_challenge: createHash("sha256").update(code_verifier).digest("base64url"), code_challenge_method: "S256" };
      const request = (redirect_uri: string) => fetch(metadata.authorization_endpoint + "?" +
        new URLSearchParams({ ...params, redirect_uri }), { redirect: "manual" });
      expect((await request(redirect_uri + "other")).status).toBe(400);
      expect((await request("http://127.0.0.2:33418/")).status).toBe(400);
      expect(prompts).toBe(0);
      const response = await request(redirect_uri);
      expect(response.status).toBe(302);
      expect(prompts).toBe(1);
      const code = new URL(response.headers.get("location")!).searchParams.get("code")!;
      const exchange = await fetch(metadata.token_endpoint, { method: "POST",
        body: new URLSearchParams({ client_id, grant_type: "authorization_code", code, code_verifier, redirect_uri, resource: url }) });
      expect(exchange.status).toBe(200);
      const token = (await exchange.json()).access_token;
      expect(token).not.toBe(previous);
      expect(server.access.accepts("Bearer " + token)).toBeTrue();
      expect(JSON.stringify(storage.read("clients.json"))).not.toContain(token);
      previous = token;
    } finally { server.stop(); }
  }
});

test.skipIf(!process.env.HIGHTEX_TEST_MCP_INTERFACE)("selected private interface over HTTP and HTTPS", async () => {
  const lan = new McpNetwork().interfaces().find(a => a.name === process.env.HIGHTEX_TEST_MCP_INTERFACE);
  if (!lan) throw Error("No private interface selected");
  const vault = { encryptString: (s: string) => Buffer.from(s), decryptString: (b: Buffer) => b.toString() };
  const certs = new McpCertificates(new McpStorage(join(dir, "lan")), () => vault);
  for (const lanHttps of [true, false]) {
    const server = new WritingServer();
    try {
      const tls = lanHttps ? await certs.load(lan.ip) : undefined;
      const { url } = await server.start(async () => ({ result: {} }), 0, "readOnly",
        { settings: { ...defaults, lan, lanHttps, httpsPort: 0 }, tls });
      const send = (headers = {}) => fetch(url, { headers, tls: tls ? { ca: certs.publicPem() } : undefined });
      expect((await send()).status).toBe(401);
      if (!lanHttps) {
        expect((await send()).headers.get("www-authenticate")).toBe("Bearer");
        expect((await fetch(new URL("/.well-known/oauth-authorization-server", url))).status).toBe(404);
        expect((await fetch(new URL("/register", url), { method: "POST" })).status).toBe(404);
      }
      const headers = { Authorization: "Bearer " + server.auth.manual() };
      expect((await send({ ...headers, Origin: "https://example.com" })).status).toBe(403);
      expect((await send(headers)).status).not.toBe(401);
      expect(server.access.peer?.ip).toBe(lan.ip);
      expect((await fetch(server.agentUrl, { headers })).status).toBe(401);
    } finally { server.stop(); }
  }
});

test("approval times out, rejects stale decisions and throttles the actual source", async () => {
  const { EventEmitter } = await import("node:events");
  const { McpAuthorization } = await import("../electron/server/mcp/authorization");
  const resource = "https://localhost:23122/mcp";
  const access = new McpSessionManager("readOnly", defaults, () => {}, () => {}, () => true);
  let request = "", timedOut = false;
  const auth = new McpAuthorization(access, resource, (pending, _, timeout) => {
    if (pending) request = pending.request;
    if (timeout) timedOut = true;
  }, 20);
  const redirect_uri = "http://localhost:4321/callback";
  const dispatch = async (url: string, ip = "127.0.0.1") => {
    const registering = url === "/register";
    const req = {
      method: registering ? "POST" : "GET", url, headers: { "content-type": "application/json" },
      socket: { remoteAddress: ip },
      async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ redirect_uris: [redirect_uri] })); },
    };
    const res = Object.assign(new EventEmitter(), {
      status: 0, location: "", json: {},
      writeHead(status: number, headers: Record<string, string>) {
        this.status = status;
        this.location = headers.Location;
        return this;
      },
      end(text?: string) { if (text) this.json = JSON.parse(text); },
    });
    await auth.handle(req as unknown as import("node:http").IncomingMessage, res as unknown as import("node:http").ServerResponse);
    return res;
  };
  const { client_id } = (await dispatch("/register")).json as { client_id: string };
  const query = "/authorize?" + new URLSearchParams({ client_id, redirect_uri, resource, response_type: "code",
    code_challenge_method: "S256", code_challenge: "A".repeat(43), state: "s" });
  expect((await dispatch(query)).location).toContain("access_denied");
  expect(timedOut).toBeTrue();
  expect(() => auth.decide(request, true)).toThrow();
  expect(access.peer).toBeUndefined();
  for (let i = 0; i < 4; i++) expect((await dispatch("/authorize")).status).toBe(400);
  expect((await dispatch("/authorize")).status).toBe(429);
  expect((await dispatch("/authorize", "192.168.0.2")).status).toBe(400);
  auth.close();
});
