import WebSocket from "ws";
import { desktopSocketHeaders } from "./desktop-headers";

export class InboxSocket {
  private socket?: WebSocket;
  private reconnect?: ReturnType<typeof setTimeout>;
  private attempts = 0;
  private closed = false;

  constructor(
    private readonly origin: string,
    private readonly ticket: () => Promise<string | null>,
    private readonly refresh: () => void,
    private readonly unavailable: () => void,
  ) {}

  async connect() {
    const url = new URL("/ws/notifications", this.origin);
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      return this.unavailable();
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    try {
      const ticket = await this.ticket();
      if (this.closed) return;
      if (!ticket) return this.unavailable();
      const ws = new WebSocket(url, ["hightex", "ticket." + ticket], {
        headers: desktopSocketHeaders,
        handshakeTimeout: 10000, maxPayload: 256, perMessageDeflate: false,
      });
      this.socket = ws;
      let heartbeat: ReturnType<typeof setInterval> | undefined;
      let alive = true;
      ws.on("open", () => {
        if (this.closed) return ws.terminate();
        this.refresh();
        heartbeat = setInterval(() => {
          if (!alive) return ws.terminate();
          alive = false;
          if (ws.readyState === WebSocket.OPEN) ws.ping();
        }, 45000);
      });
      ws.on("pong", () => {
        alive = true;
        this.attempts = 0;
      });
      ws.on("message", (data) => {
        if (!this.closed && data.toString() === '{"type":"notifications.changed"}')
          this.refresh();
      });
      ws.on("error", () => ws.terminate());
      ws.once("close", () => {
        clearInterval(heartbeat);
        this.retry();
      });
    } catch {
      this.retry();
    }
  }

  private retry() {
    if (this.closed) return;
    const delay = Math.min(120000, 2000 * 2 ** this.attempts++);
    this.reconnect = setTimeout(() => void this.connect(), delay * (0.5 + Math.random() / 2));
  }

  close() {
    this.closed = true;
    clearTimeout(this.reconnect);
    this.socket?.terminate();
  }
}
