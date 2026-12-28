import { randomBytes } from "node:crypto";
import type { Access, McpSettings, Peer } from "../../../shared/mcp";
import type { WritingMode } from "../../../shared/writing";

export function operatingSystem(ua = "") {
  return /Windows|win32/i.test(ua) ? "Windows" : /Android/i.test(ua) ? "Android" :
    /iPhone|iPad/i.test(ua) ? "iOS" : /Macintosh|Mac OS|darwin/i.test(ua) ? "macOS" :
    /Linux/i.test(ua) ? "Linux" : "";
}

export function identity(value = "") {
  return value.replace(/[^\p{L}\p{N} ._()+-]/gu, "").trim().slice(0, 80);
}

export class McpSessionManager {
  private credential?: { token: string; peer: Peer; created: number; last: number; connected: boolean };
  private timer?: ReturnType<typeof setTimeout>;
  private closed = false;
  constructor(public mode: WritingMode, private settings: McpSettings,
    private changed: (peer?: Peer, result?: Access["result"]) => void,
    private expire: () => void, private valid: () => boolean) {}

  get peer() { return this.credential?.peer; }
  get validUntil() {
    const c = this.credential;
    if (!c) return;
    const limited = c.peer.kind === "manual" && this.settings.lan && !this.settings.lanHttps;
    return c.created + (limited ? Math.min(15, this.settings.maxMinutes) : this.settings.maxMinutes) * 60000;
  }
  get expires() {
    if (this.credential) return Math.min(this.validUntil!, this.credential.last + this.settings.idleMinutes * 60000);
  }

  issue(peer: Peer, token = randomBytes(32).toString("hex")) {
    if (this.closed || !this.valid() || this.credential) throw Error("mcp.busy");
    const now = Date.now();
    this.credential = { token, peer, created: now, last: now, connected: false };
    this.arm();
    this.changed(peer);
    return token;
  }

  connected() {
    const c = this.credential;
    if (!c || c.connected) return;
    c.connected = true;
    this.changed(c.peer, "connected");
  }

  rotateAgent() {
    if (this.peer?.kind !== "acp" || !this.live()) throw Error("mcp.expired");
    return this.credential!.token = randomBytes(32).toString("hex");
  }

  private arm() {
    clearTimeout(this.timer);
    const expires = this.expires;
    if (!expires) return;
    this.timer = setTimeout(() => {
      if (this.live()) this.arm();
    }, Math.max(1, expires - Date.now()));
    this.timer.unref();
  }

  live() {
    if (this.closed || !this.credential) return false;
    if (!this.valid() || Date.now() >= this.expires!) {
      this.expire();
      return false;
    }
    return true;
  }

  accepts(header?: string) {
    return this.live() && header === "Bearer " + this.credential!.token;
  }

  touch() {
    if (this.live()) this.credential!.last = Date.now();
  }

  authenticate(header: string | undefined, ip: string, ua: string | undefined, localAgent: boolean | undefined) {
    if (!this.accepts(header)) return false;
    const c = this.credential!;
    if (localAgent !== undefined && (c.peer.kind === "acp") !== localAgent) return false;
    if (c.peer.ip && c.peer.ip !== ip) return false;
    c.last = Date.now();
    if (!c.connected) {
      c.peer.ip = ip;
      if (c.peer.kind === "manual") {
        c.peer.os = operatingSystem(ua);
        c.peer.name = ua?.includes(c.token) ? "" : identity(ua?.split(/[ /]/)[0]);
      }
      this.connected();
    }
    return true;
  }

  close(result: Access["result"]) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    const peer = this.peer;
    this.credential = undefined;
    if (peer) this.changed(peer, result);
  }
}
