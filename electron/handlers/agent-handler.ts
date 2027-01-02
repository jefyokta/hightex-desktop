import { dialog, type BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { isAbsolute } from "node:path";
import { IPCMain } from "../utilities/ipc-main";
import { AgentClient } from "../server/agent-client";
import { agentConfig, type AgentResult } from "../../shared/agent";
import type { WritingServer } from "../server/writing-server";

export class DocumentAgent {
  private client?: AgentClient;
  private starting = false;
  constructor(
    private window: BrowserWindow,
    private server: WritingServer,
    private verify: (proof: unknown) => Promise<void>,
    private revoke: () => void,
    private valid: () => boolean,
  ) {}

  owns(event: IpcMainInvokeEvent, session: string) {
    return this.valid() && this.server.session === session &&
      event.sender === this.window.webContents && event.senderFrame === event.sender.mainFrame;
  }

  private async connect(input: unknown, proof: unknown): Promise<AgentResult> {
    const parsed = agentConfig.safeParse(input);
    if (!parsed.success || !isAbsolute(parsed.data.executable)) return "failed";
    if (this.client || this.starting || this.server.auth.busy) return "busy";
    this.starting = true;
    try {
      const config = parsed.data;
      const id = config.language === "id";
      const ask = async (message: string, detail: string) => {
        if (!this.valid()) return false;
        const result = await dialog.showMessageBox(this.window, {
          type: "warning", message, detail, defaultId: 0, cancelId: 0,
          buttons: id ? ["Tolak", "Izinkan sekali"] : ["Deny", "Allow once"],
        });
        return this.valid() && result.response === 1;
      };
      const approved = await ask(id
        ? "Jalankan program ini sebagai agen? Program memiliki akses akun lokal Anda dan dapat mengirim dokumen ke penyedianya."
        : "Run this agent? The program has your local account privileges and may send the document to its provider.",
        JSON.stringify([config.executable, ...config.args]));
      if (!approved) return "denied";
      await this.verify(proof);
      if (!this.valid()) return "denied";
      this.server.auth.agent(config.name);
      const client: AgentClient = new AgentClient({
        url: this.server.agentUrl,
        issueToken: () => this.server.access.rotateAgent(),
        revoke: this.revoke,
        allowOnce: detail => ask(id ? "Izinkan tindakan agen ini?" : "Allow this agent action?", detail),
        event: event => {
          if (this.client !== client) return;
          if (event.type === "closed") this.client = undefined;
          else this.server.access.touch();
          if (this.valid()) this.window.webContents.send("agent:event", this.server.session, event);
        },
      });
      this.client = client;
      const result = await client.connect(config);
      if (result === "ok" && this.valid()) this.server.access.connected();
      else if (this.client === client) this.stop();
      return result;
    } finally { this.starting = false; }
  }

  async run(action: string, input: unknown, proof?: unknown): Promise<AgentResult> {
    if (action === "connect") return this.connect(input, proof);
    if (action === "disconnect") { this.stop(); return "ok"; }
    if (!this.client || this.starting) return "busy";
    if (action === "cancel") return this.client.cancel();
    if (action === "newSession") {
      const result = await this.client.newSession();
      if (result !== "ok" && result !== "busy") this.stop();
      return result;
    }
    if (action === "send" && typeof input === "string" && input.trim() && input.length <= 100000)
      return this.client.send(input);
    return "failed";
  }

  stop() {
    this.client?.stop();
    this.client = undefined;
  }
}

export function registerAgent(current: () => DocumentAgent | undefined) {
  for (const action of ["connect", "send", "cancel", "newSession", "disconnect"])
    IPCMain.handle("agent:" + action, (event, session: string, input: unknown, proof?: unknown) => {
      const agent = current();
      if (!agent?.owns(event, session)) throw Error("Agent session expired");
      return agent.run(action, input, proof);
    });
}
