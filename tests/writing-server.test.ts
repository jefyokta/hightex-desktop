import { expect, test } from "bun:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { WritingServer } from "../electron/server/writing-server";
import { writingTools, type WritingCall } from "../shared/writing";

test("authenticated MCP tools and resources remain bound to one local session", async () => {
  const calls: WritingCall[] = [];
  const server = new WritingServer();
  const client = new Client({ name: "fixture", version: "1.0" });
  try {
    const { url, token } = await server.start(async call => {
      calls.push(call);
      return { result: { ok: true } };
    }, 0);
    const headers = { Authorization: "Bearer " + token };
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: { ...headers, Origin: "https://elsewhere.invalid" } })).status).toBe(403);
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
    expect(client.getInstructions()).toContain("get_writing_guide");
    const catalog = (await client.listTools()).tools;
    const tools = catalog.map(t => t.name);
    expect(tools.sort()).toEqual([...Object.keys(writingTools).filter(name => name !== "request_review"), "get_writing_guide", "wait_for_message", "send_message"].sort());
    expect(catalog.find(t => t.name === "get_writing_guide")?.annotations?.readOnlyHint).toBe(true);
    expect(tools).not.toContain("accept_draft");
    const readMarkdown = async (uri: string) => {
      const [resource] = (await client.readResource({ uri })).contents;
      if (!("text" in resource)) throw Error("Expected Markdown for " + uri);
      return resource.text;
    };
    const grammar = await readMarkdown("hightex://grammar/markdown");
    const uri = "hightex://guide/writing";
    expect((await client.listResources()).resources.map(r => r.uri)).toContain(uri);
    const guide = await readMarkdown(uri);
    expect(guide).toContain("Never invent");
    expect(guide).toContain("get_draft_status");
    const reply = await client.callTool({ name: "get_writing_guide", arguments: {} });
    const [content] = reply.content;
    if (content.type !== "text") throw Error("Expected writing instructions");
    const data = JSON.parse(content.text);
    expect(data.guide).toBe(guide);
    expect(data.grammar).toContain("@cite");
    expect(grammar).toContain(data.grammar);
    expect((await client.listPrompts()).prompts.map(p => p.name)).toContain("academic_writing");
    const task = "Ringkas paragraf yang saya pilih.";
    const prompt = await client.getPrompt({ name: "academic_writing", arguments: { task } });
    expect(prompt.messages[0].role).toBe("user");
    const message = prompt.messages[0].content;
    if (message.type !== "text") throw Error("Expected writing prompt");
    expect(message.text).toContain(data.guide);
    expect(message.text).toContain(data.grammar);
    expect(message.text).toContain(task);
    expect(calls).toHaveLength(0);
    const result = await client.callTool({ name: "read_chapter", arguments: { chapter: "1" } });
    expect(result.isError).toBeFalsy();
    expect(calls).toEqual([{ name: "read_chapter", args: { chapter: "1" } }]);
    await client.callTool({ name: "read_chapter", arguments: { chapter: 2 } }).catch(() => undefined);
    expect(calls).toHaveLength(1);
  } finally {
    await client.close();
    server.stop();
  }
});

for (const mode of ["readOnly", "workspace"] as const) {
  test(`${mode} applies to the external and ACP credentials`, async () => {
    const calls: string[] = [];
    const server = new WritingServer();
    try {
      const { url, token } = await server.start(async call => {
        calls.push(call.name);
        return { result: {} };
      }, 0, mode);
      for (const key of [token, server.issueAgentToken()]) {
        const client = new Client({ name: "fixture", version: "1.0" });
        const headers = { Authorization: "Bearer " + key };
        try {
          await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
          const tools = (await client.listTools()).tools.map(tool => tool.name);
          expect(tools).toContain("read_chapter");
          for (const name of ["begin_draft", "import_references", "import_image", "evaluate_draft", "request_review"])
            expect(tools.includes(name)).toBe(mode === "workspace");
          await client.callTool({ name: "request_review", arguments: {} }).catch(() => undefined);
        } finally {
          await client.close();
        }
      }
      expect(calls).toEqual(mode === "workspace" ? ["request_review", "request_review"] : []);
    } finally { server.stop(); }
  });
}
