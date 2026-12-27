import { expect, test } from "bun:test";
import { AgentClient } from "../electron/server/agent-client";
import { WritingServer } from "../electron/server/writing-server";
import type { AgentEvent } from "../shared/agent";

test("ACP conversations can use MCP, stream, cancel and revoke only their own token", async () => {
  const server = new WritingServer();
  const { url, token } = await server.start(async () => ({result:{title:"Fixture"}}), 0);
  const events: AgentEvent[] = [];
  let permission = "", key = "";
  const host = {
    url, issueToken: () => key = server.issueAgentToken(), revoke: () => server.revokeAgent(),
    allowOnce: async (detail: string) => { permission = detail; return false; },
    event: (event: AgentEvent) => events.push(event),
  };
  const config = {name:"Fixture", language:"en" as const, executable:Bun.which("node")!,
    args:[import.meta.dir + "/integration/fixture-acp.mjs"]};
  const status = async (value: string) => (await fetch(url, {headers:{Authorization:"Bearer "+value}})).status;
  const client = new AgentClient(host);
  try {
    expect(await new AgentClient(host).connect({...config,args:[...config.args,"no-http"]})).toBe("unsupported");
    expect(await client.connect(config)).toBe("ok");
    expect(key).not.toBe(token);
    expect(await client.send("first")).toBe("ok");
    expect(await client.send("second")).toBe("ok");
    expect(events[0]?.type).toBe("prompt");
    expect(events.filter(event => event.type === "prompt")).toHaveLength(2);
    expect(events.filter(e => e.type === "text").map(e => e.text).join("")).toBe("Fixture 1Fixture 2");
    expect(events.some(e => e.type === "tool")).toBeTrue();
    expect(await client.send("permission")).toBe("ok");
    expect(permission).toContain("Fixture action");
    const wait = client.send("wait");
    expect(await client.cancel()).toBe("ok");
    expect(await wait).toBe("cancelled");
    const old = key;
    expect(await client.newSession()).toBe("ok");
    expect(await status(old)).toBe(401);
    expect(await client.send("new")).toBe("ok");
    client.stop();
    expect(await status(key)).toBe(401);
    expect(await status(token)).not.toBe(401);
  } finally { client.stop(); server.stop(); }
}, 15000);
