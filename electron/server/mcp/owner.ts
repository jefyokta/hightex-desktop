import { accountRequest } from "../../transports/account-transport";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { McpStorage } from "./storage";
import type { Proof } from "../../../shared/mcp";

const verifier = z.strictObject({ salt: z.hex().length(32), hash: z.hex().length(64) });
const credentials = z.strictObject({
  password: verifier.optional(), recovery: verifier.optional(), native: z.boolean(),
});
type Credentials = z.infer<typeof credentials>;

async function derive(value: string, salt = randomBytes(16).toString("hex")) {
  const hash = await new Promise<Buffer>((resolve, reject) =>
    scrypt(value, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key)));
  return { salt, hash: hash.toString("hex") };
}

export async function confirmCloud(base: string, account: string, token: string, password: string) {
  const url = new URL("auth/confirm-password", base);
  if (url.protocol !== "https:") throw Error("mcp.httpsRequired");
  const response = await accountRequest(base, "auth/confirm-password", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ password }),
  }).catch(() => { throw Error("mcp.offline"); });
  if ([401, 403].includes(response.status)) throw Error("mcp.expired");
  if (response.status === 429) throw Error("mcp.limited");
  if (response.status === 422) throw Error("mcp.wrong");
  if (response.status >= 500) throw Error("mcp.offline");
  const result = z.object({ verified: z.literal(true), account: z.string() }).safeParse(response.data);
  if (!response.ok || !result.success || result.data.account !== account) throw Error("mcp.outdated");
}

export class McpOwnerVerification {
  private busy = false;
  private attempts: number[] = [];
  private data: Credentials;
  constructor(private store: McpStorage, private os: () => Promise<boolean>,
    private cloud?: (password: string) => Promise<void>, private file = "owner.json") {
    this.data = credentials.parse(store.read(this.file) ?? { native: false });
  }
  get configured() { return !!this.cloud || !!this.data.password; }
  get native() { return this.data.native; }

  private async guard<T>(work: () => Promise<T>) {
    this.attempts = this.attempts.filter(t => Date.now() - t < 60000);
    if (this.busy || this.attempts.length >= 5) throw Error("mcp.limited");
    this.busy = true;
    this.attempts.push(Date.now());
    try {
      const result = await work();
      this.attempts = [];
      return result;
    } finally { this.busy = false; }
  }

  private async password(value: string, recover = false) {
    if (this.cloud) return this.cloud(value);
    const saved = recover ? this.data.recovery : this.data.password;
    if (!saved || !timingSafeEqual(Buffer.from(saved.hash), Buffer.from((await derive(value, saved.salt)).hash)))
      throw Error("mcp.wrong");
  }

  verify(proof: Proof) {
    return this.guard(async () => {
      if (typeof proof === "string") return this.password(proof);
      if (!this.native || !await this.os()) throw Error("mcp.cancelled");
    });
  }

  setNative(password: string, enabled: boolean) {
    return this.guard(async () => {
      await this.password(password);
      if (enabled && !await this.os()) throw Error("mcp.cancelled");
      this.save({ ...this.data, native: enabled });
    });
  }

  change(previous: string, next: string, recover: boolean) {
    return this.guard(async () => {
      if (this.cloud || next.length < 8 || next.length > 1024) throw Error("mcp.wrong");
      if (this.configured) await this.password(previous, recover);
      const code = randomBytes(24).toString("base64url");
      this.save({ password: await derive(next), recovery: await derive(code), native: false });
      return code;
    });
  }

  private save(data: Credentials) {
    this.store.save(this.file, data);
    this.data = data;
  }
}
