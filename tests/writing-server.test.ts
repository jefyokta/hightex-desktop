import { expect, test } from "bun:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { WritingServer } from "../electron/server/writing-server";
import { writingTools, type WritingCall } from "../shared/writing";

test("authenticated MCP tools and resources remain bound to one local session", async () => {
  const calls: WritingCall[] = [];
  const server = new WritingServer();
  const client = new Client({ name: "fixture", version: "1.0" });
  try {
    const { url } = await server.start(async call => {
      calls.push(call);
      return { result: { ok: true } };
    }, 0, "interactive");
    const token = server.auth.manual();
    const headers = { Authorization: "Bearer " + token };
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: { ...headers, Origin: "https://elsewhere.invalid" } })).status).toBe(403);
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
    expect(client.getInstructions()).toContain("get_writing_guide");
    const catalog = (await client.listTools()).tools;
    const tools = catalog.map(t => t.name);
    expect(tools.sort()).toEqual([...Object.keys(writingTools).filter(name => !["request_review", "create_checkpoint", "get_changes"].includes(name)), "get_writing_guide", "wait_for_message", "send_message"].sort());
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

for (const mode of ["readOnly", "interactive", "workspace"] as const) {
  for (const kind of ["manual", "acp"] as const) {
    test(`${mode} enforces catalog and dispatch for ${kind}`, async () => {
      const calls: string[] = [];
      const server = new WritingServer();
      const client = new Client({ name: "fixture", version: "1.0" });
      try {
        const { url } = await server.start(async call => {
          calls.push(call.name);
          return { result: {} };
        }, 0, mode);
        if (kind === "acp") server.auth.agent("Fixture");
        const key = kind === "acp" ? server.access.rotateAgent() : server.auth.manual();
        const headers = { Authorization: "Bearer " + key };
        await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
        const tools = (await client.listTools()).tools.map(tool => tool.name);
        expect(tools.length).toBe(({ readOnly: 20, interactive: 30, workspace: 33 })[mode] - (kind === "acp" ? 2 : 0));
        for (const name of ["wait_for_message", "send_message"])
          expect(tools.includes(name)).toBe(kind === "manual");
        for (const name of ["read_chapter", "read_table", "read_attachment", "read_image", "inspect_layout", "get_diagnostics"])
          expect(tools).toContain(name);
        for (const name of ["update_metadata", "begin_draft", "import_references", "import_image", "evaluate_draft", "manage_comment"])
          expect(tools.includes(name)).toBe(mode !== "readOnly");
        for (const name of ["get_changes", "create_checkpoint", "request_review"])
          expect(tools.includes(name)).toBe(mode === "workspace");
        const inputs = {
          read_attachment: { id: "test" }, inspect_document: { report: "stats" },
          manage_comment: { action: "resolve", id: "test" },
          get_changes: { view: "history" }, create_checkpoint: {}, request_review: {},
        };
        for (const [name, args] of Object.entries(inputs)) {
          const ok = await client.callTool({ name, arguments: args }).then(reply => !reply.isError, () => false);
          expect(ok).toBe(tools.includes(name));
        }
        expect(calls).toEqual(Object.keys(inputs).filter(name => tools.includes(name)));
      } finally {
        await client.close();
        server.stop();
      }
    });
  }
}
