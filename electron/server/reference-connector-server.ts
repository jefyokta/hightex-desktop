import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { randomBytes } from "node:crypto";
import {
  REFERENCE_CONNECTOR_PORT,
  validateConnectorSave,
  type ReferenceConnectorSave,
  type ReferenceConnectorStatus,
  type ReferenceConnectorResult,
} from "../../shared/reference-connector";

interface ConnectorHost {
  status(): Pick<ReferenceConnectorStatus, "state" | "workspace">;
  save(request: ReferenceConnectorSave): Promise<ReferenceConnectorResult>;
}

/** Local extension transport. Database writes remain owned by the workspace renderer. */
export class ReferenceConnectorServer {
  private server?: Server;
  private readonly token = randomBytes(32).toString("hex");

  constructor(private readonly host: ConnectorHost) {}

  async start(port = REFERENCE_CONNECTOR_PORT): Promise<number> {
    if (this.server) throw Error("Reference connector already started");
    const server = createServer((request, response) => {
      void this.handle(request, response);
    });
    server.requestTimeout = 30000;
    server.headersTimeout = 5000;
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    this.server = server;
    const address = server.address();
    if (!address || typeof address === "string")
      throw Error("Reference connector address unavailable");
    return address.port;
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    if (!server) return;
    server.closeIdleConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }

  private async handle(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    const json = (status: number, value: unknown) => {
      response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(JSON.stringify(value));
    };
    try {
      const address = this.server?.address();
      const expectedHost =
        address && typeof address !== "string"
          ? `127.0.0.1:${address.port}`
          : "";
      if (request.headers.host !== expectedHost) {
        json(403, { error: "Local connector host required" });
        return;
      }
      const origin = request.headers.origin;
      if (origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) {
        json(403, { error: "Browser extension required" });
        return;
      }
      if (origin) response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Vary", "Origin");
      if (request.method === "OPTIONS") {
        if (!origin) {
          json(403, { error: "Extension origin required" });
          return;
        }
        response.setHeader(
          "Access-Control-Allow-Methods",
          "GET, POST, OPTIONS",
        );
        response.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization, X-HighTex-Connector",
        );
        response.writeHead(204);
        response.end();
        return;
      }
      const extension = request.headers["x-hightex-connector"];
      if (
        typeof extension !== "string" ||
        !/^[a-p]{32}$/.test(extension) ||
        (origin && origin !== `chrome-extension://${extension}`)
      ) {
        json(403, { error: "Extension identity required" });
        return;
      }
      if (request.method === "GET" && request.url === "/v1/status") {
        json(200, {
          app: "hightex",
          version: 1,
          ...this.host.status(),
          token: this.token,
        } satisfies ReferenceConnectorStatus);
        return;
      }
      if (request.method !== "POST" || request.url !== "/v1/references") {
        json(404, { error: "Not found" });
        return;
      }
      if (request.headers.authorization !== `Bearer ${this.token}`) {
        json(401, { error: "Reconnect to HighTex" });
        return;
      }
      if (
        request.headers["content-type"]?.split(";")[0].trim() !==
        "application/json"
      ) {
        json(415, { error: "JSON required" });
        return;
      }
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 2000000) {
          json(413, { error: "Reference request exceeds 2 MB" });
          return;
        }
        chunks.push(Buffer.from(chunk));
      }
      let input: ReferenceConnectorSave;
      try {
        input = validateConnectorSave(
          JSON.parse(Buffer.concat(chunks).toString("utf8")),
        );
      } catch (error) {
        json(400, {
          error: error instanceof Error ? error.message : String(error),
        });
        return;
      }
      const state = this.host.status();
      if (
        state.state !== "ready" ||
        state.workspace?.id !== input.workspaceId
      ) {
        json(409, { error: "Workspace HighTex berubah atau belum tersedia." });
        return;
      }
      const result = await this.host.save(input);
      json(
        result.state === "saved"
          ? 200
          : result.state === "pending"
            ? 202
            : result.retryable
              ? 503
              : 422,
        result,
      );
    } catch (error) {
      if (!response.headersSent)
        json(503, {
          error: error instanceof Error ? error.message : String(error),
        });
      else response.end();
    }
  }
}
