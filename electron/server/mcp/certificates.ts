import { X509Certificate, createPrivateKey } from "node:crypto";
import { createSecureContext } from "node:tls";
import { generate } from "selfsigned";
import { z } from "zod";
import type { McpStorage } from "./storage";

const stored = z.strictObject({ cert: z.string(), encrypted: z.string(), authority: z.string().optional() });
type Vault = { encryptString(value: string): Buffer; decryptString(value: Buffer): string };

export class McpCertificates {
  constructor(private store: McpStorage, private vault: () => Vault) {}

  private read() { return stored.optional().parse(this.store.read("tls.json")); }
  info() {
    const saved = this.read();
    if (!saved) return;
    const x509 = new X509Certificate(saved.cert);
    return { expires: x509.validTo, fingerprint: new X509Certificate(saved.authority ?? saved.cert).fingerprint256 };
  }
  publicPem() {
    const data = this.read();
    if (!data) throw Error("mcp.badCertificate");
    return new X509Certificate(data.authority ?? data.cert).toString();
  }

  async generate(host: string) {
    // Only the public issuer survives generation. Its key signs exactly one server certificate.
    const issuer = await generate([{ name: "commonName", value: "HighTex MCP " + crypto.randomUUID() }], {
      algorithm: "sha256", keySize: 2048, notAfterDate: new Date(Date.now() + 366 * 86400000),
      extensions: [
        { name: "basicConstraints", cA: true, critical: true, pathLenConstraint: 0 },
        { name: "keyUsage", keyCertSign: true, critical: true },
      ],
    });
    const result = await generate([{ name: "commonName", value: "HighTex MCP" }], {
      ca: { cert: issuer.cert, key: issuer.private },
      algorithm: "sha256", keySize: 2048, notAfterDate: new Date(Date.now() + 365 * 86400000),
      extensions: [
        { name: "basicConstraints", cA: false, critical: true },
        { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
        { name: "extKeyUsage", serverAuth: true },
        { name: "subjectAltName", altNames: [
          { type: 2, value: "localhost" }, { type: 7, ip: "127.0.0.1" },
          ...(host === "localhost" ? [] : [{ type: 7 as const, ip: host }]),
        ] },
      ],
    });
    this.import(result.cert, result.private, host, issuer.cert);
  }

  import(pem: string, key: string, host: string, authority?: string) {
    const cert = (pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [])
      .map(block => new X509Certificate(block).toString()).join("\n");
    this.validate(cert, key, host);
    this.store.save("tls.json", { cert, authority, encrypted: this.vault().encryptString(key).toString("base64") });
  }

  private validate(cert: string, key: string, host: string) {
    try {
      const x509 = new X509Certificate(cert);
      const match = host === "localhost" ? x509.checkHost(host, { subject: "never" }) : x509.checkIP(host);
      if (!match || Date.parse(x509.validFrom) > Date.now() || Date.parse(x509.validTo) <= Date.now() ||
          !x509.checkPrivateKey(createPrivateKey(key))) throw Error();
      createSecureContext({ cert, key });
      return { cert, key };
    } catch { throw Error("mcp.badCertificate"); }
  }

  async load(host: string) {
    if (!this.read()) await this.generate(host);
    const { cert, encrypted } = this.read()!;
    return this.validate(cert, this.vault().decryptString(Buffer.from(encrypted, "base64")), host);
  }
}
