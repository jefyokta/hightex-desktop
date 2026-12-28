import OAuth from "@node-oauth/oauth2-server";
import { randomUUID, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import type { Approval, Peer } from "../../../shared/mcp";
import { identity, McpSessionManager, operatingSystem } from "./session";
import type { McpStorage } from "./storage";

function redirectAllowed(value: string) {
  try {
    const u = new URL(value);
    return !u.username && !u.password && !value.includes("#") && !/[\s\\]/.test(value) &&
      !["code", "error", "state", "iss"].some(key => u.searchParams.has(key)) &&
      (u.protocol === "https:" || (u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)));
  } catch { return false; }
}

const registration = z.object({
  redirect_uris: z.array(z.string().max(2048).refine(redirectAllowed)).min(1).max(10),
  client_name: z.string().max(128).optional(),
  token_endpoint_auth_method: z.literal("none").optional(),
  grant_types: z.array(z.string()).refine(a => a.includes("authorization_code")).optional(),
  response_types: z.array(z.string()).refine(a => a.includes("code")).optional(),
});

// VS Code registers a portless loopback URI and can bind an ephemeral port.
// Match the raw remainder exactly. The code exchange still needs the full URI.
function matchesRedirect(uri: string, client: OAuth.Client) {
  if (!uri || !redirectAllowed(uri)) return false;
  if (client.redirectUris?.includes(uri)) return true;
  const loopback = /^(http:\/\/(?:127\.0\.0\.1|\[::1\])):([1-9]\d{0,4})(\/.*)$/.exec(uri);
  return !!loopback && !!client.redirectUris?.includes(loopback[1] + loopback[3]);
}

const knownClients = z.array(z.object({
  resource: z.string(), id: z.uuid(), name: z.string().max(80),
  redirectUris: registration.shape.redirect_uris,
})).max(100);

async function body(req: IncomingMessage, type: string) {
  if (req.headers["content-type"]?.split(";")[0].trim() !== type) throw Error();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > 16384) throw Error();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}

function fields(params: URLSearchParams) {
  for (const key of params.keys()) if (params.getAll(key).length !== 1) throw Error();
  return Object.fromEntries(params);
}

export class McpAuthorization {
  private clients = new Map<string, OAuth.Client>();
  private rates = new Map<string, number[]>();
  private code?: OAuth.AuthorizationCode;
  private pending?: { data: Approval; finish(grant: boolean, timeout?: boolean): void };
  private exchanging = false;
  private closed = false;
  private oauth: OAuth;
  constructor(private session: McpSessionManager, private resource: string,
    private notify: (approval?: Approval, denied?: Peer, timeout?: boolean) => void,
    private approvalMillis = 120000, private registrations?: McpStorage) {
    const model: OAuth.AuthorizationCodeModel = {
      getClient: async id => this.client(id),
      validateRedirectUri: async (uri, client) => matchesRedirect(uri, client),
      getAccessToken: async () => false,
      generateAccessToken: async () => randomBytes(32).toString("hex"),
      saveAuthorizationCode: async (code, client, user) => {
        if (this.closed || this.session.peer) return false;
        return this.code = { ...code, client, user };
      },
      getAuthorizationCode: async value => this.code?.authorizationCode === value && this.code,
      revokeAuthorizationCode: async code => {
        if (!this.code || code.authorizationCode !== this.code.authorizationCode) return false;
        this.code = undefined;
        return true;
      },
      saveToken: async (token, client, user) => ({ accessToken: token.accessToken, client, user }),
    };
    this.oauth = new OAuth({ model, requirePKCE: true, authorizationCodeLifetime: 60 });
  }

  private known() {
    const saved = knownClients.safeParse(this.registrations?.read("clients.json"));
    return saved.success ? saved.data : [];
  }
  private client(id: string): OAuth.Client | undefined {
    const current = this.clients.get(id);
    if (current || !this.registrations || !z.uuid().safeParse(id).success) return current;
    const saved = this.known().find(c => c.id === id && c.resource === this.resource);
    if (saved) return { id, name: saved.name, redirectUris: saved.redirectUris, grants: ["authorization_code"] };
  }

  private remember(client: OAuth.Client) {
    // Keep public registration metadata only. Each new session requires consent and PKCE.
    if (!this.registrations || !this.clients.has(client.id)) return;
    const { id, name, redirectUris } = client;
    this.registrations.save("clients.json", [
      { resource: this.resource, id, name, redirectUris }, ...this.known(),
    ].slice(0, 100));
  }

  get approval() { return this.pending?.data; }
  get busy() {
    return !!(this.closed || this.session.peer || this.pending || this.exchanging ||
      this.code && this.code.expiresAt.getTime() > Date.now());
  }
  manual() {
    if (this.busy) throw Error("mcp.busy");
    return this.session.issue({ name: "", os: "", ip: "", kind: "manual" });
  }
  agent(name: string) {
    if (this.busy) throw Error("mcp.busy");
    this.session.issue({ name: identity(name), kind: "acp", ip: "127.0.0.1", os: operatingSystem(process.platform) });
  }

  decide(request: string, allowed: boolean) {
    if (!this.pending || this.pending.data.request !== request || this.pending.data.until <= Date.now())
      throw Error("mcp.timeout");
    this.pending.finish(allowed);
  }

  close() {
    this.closed = true;
    this.pending?.finish(false);
    this.code = undefined;
    this.clients.clear();
  }

  private limited(ip: string, route: string) {
    const key = ip + route;
    const cutoff = Date.now() - 60000;
    if (this.rates.size >= 512) {
      for (const [k, v] of this.rates) if (v[v.length - 1] < cutoff) this.rates.delete(k);
      if (this.rates.size >= 512 && !this.rates.has(key)) return true;
    }
    const list = (this.rates.get(key) ?? []).filter(at => at > cutoff);
    if (list.length >= (route === "/authorize" ? 5 : 20)) return true;
    this.rates.set(key, [...list, Date.now()]);
    return false;
  }

  private ask(data: Approval, res: ServerResponse) {
    return new Promise<boolean>(resolve => {
      const cancel = () => finish(false);
      const timer = setTimeout(() => finish(false, true), this.approvalMillis);
      const finish = (grant: boolean, timeout = false) => {
        clearTimeout(timer);
        res.off("close", cancel);
        this.pending = undefined;
        this.exchanging = grant;
        this.notify(undefined, grant ? undefined : data, timeout);
        resolve(grant);
      };
      this.pending = { data, finish };
      res.once("close", cancel);
      this.notify(data);
    });
  }

  async handle(req: IncomingMessage, res: ServerResponse) {
    const origin = new URL(this.resource).origin;
    const url = new URL(req.url!, origin);
    const ip = req.socket.remoteAddress!;
    const json = (status: number, data: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    };
    const fail = (error = "invalid_request", status = 400) => json(status, { error });
    const path = url.pathname;
    const get = req.method === "GET";
    if (get && ["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource"].includes(path))
      return json(200, { resource: this.resource, authorization_servers: [origin], scopes_supported: ["mcp"] });
    if (get && path === "/.well-known/oauth-authorization-server")
      return json(200, { issuer: origin, authorization_endpoint: origin + "/authorize", token_endpoint: origin + "/token",
        registration_endpoint: origin + "/register", response_types_supported: ["code"], scopes_supported: ["mcp"],
        token_endpoint_auth_methods_supported: ["none"], grant_types_supported: ["authorization_code"],
        code_challenge_methods_supported: ["S256"], authorization_response_iss_parameter_supported: true });
    if (!["/register", "/authorize", "/token"].includes(path)) return fail("not_found", 404);
    if (this.limited(ip, path)) return fail("temporarily_unavailable", 429);
    try {
      if (req.method === "POST" && path === "/register") {
        const input = registration.safeParse(JSON.parse(await body(req, "application/json")));
        if (!input.success) return fail("invalid_client_metadata");
        if (this.clients.size >= 100) return fail("temporarily_unavailable", 429);
        const id = randomUUID();
        const { redirect_uris, client_name } = input.data;
        this.clients.set(id, { id, grants: ["authorization_code"], redirectUris: redirect_uris, name: identity(client_name) });
        return json(201, { client_id: id, client_name, redirect_uris, grant_types: ["authorization_code"],
          response_types: ["code"], token_endpoint_auth_method: "none" });
      }
      if (get && path === "/authorize") {
        const q = fields(url.searchParams);
        const client = this.client(q.client_id);
        if (!client || !matchesRedirect(q.redirect_uri, client) || q.resource !== this.resource ||
            q.response_type !== "code" || q.code_challenge_method !== "S256" ||
            !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge) || !/^[!-~]{1,1024}$/.test(q.state ?? "") ||
            (q.scope && q.scope !== "mcp") || q.allowed !== undefined) return fail();
        if (this.busy) return fail("temporarily_unavailable", 409);
        const peer: Peer = { ip, kind: "oauth", name: client.name, os: operatingSystem(req.headers["user-agent"]) };
        const target = new URL(q.redirect_uri);
        target.searchParams.set("state", q.state);
        target.searchParams.set("iss", origin);
        const approved = await this.ask({ ...peer, request: randomUUID(), redirect: q.redirect_uri,
          until: Date.now() + this.approvalMillis }, res);
        if (!approved) target.searchParams.set("error", "access_denied");
        else {
          try {
            const result = await this.oauth.authorize(new OAuth.Request({ headers: {}, method: "GET", query: q, body: {} }),
              new OAuth.Response(), { authenticateHandler: { handle: async () => ({ peer }) } });
            target.searchParams.set("code", result.authorizationCode);
          } finally { this.exchanging = false; }
        }
        res.writeHead(302, { Location: target.href, "Referrer-Policy": "no-referrer" }).end();
        return;
      }
      if (req.method === "POST" && path === "/token") {
        const params = fields(new URLSearchParams(await body(req, "application/x-www-form-urlencoded")));
        if (this.exchanging || this.session.peer || !this.code || this.code.user.peer.ip !== ip || params.resource !== this.resource ||
            params.grant_type !== "authorization_code" || !params.code_verifier || !params.redirect_uri ||
            params.client_secret || req.headers.authorization) return fail("invalid_grant");
        this.exchanging = true;
        try {
          const token = await this.oauth.token(new OAuth.Request({ headers: req.headers, method: "POST", query: {}, body: params }),
            new OAuth.Response());
          this.remember(token.client);
          const access_token = this.session.issue(token.user.peer, token.accessToken);
          return json(200, { token_type: "Bearer", access_token, scope: "mcp",
            expires_in: Math.max(1, Math.floor((this.session.validUntil! - Date.now()) / 1000)) });
        } finally { this.exchanging = false; }
      }
      return fail();
    } catch { return fail(path === "/token" ? "invalid_grant" : "invalid_request"); }
  }
}
