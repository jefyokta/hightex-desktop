import { createInterface } from "node:readline";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
const send = value => console.log(JSON.stringify({ jsonrpc: "2.0", ...value }));
let client, sessionId, turns = 0, pending;
const update = update => send({ method: "session/update", params: { sessionId, update } });
for await (const line of createInterface({ input: process.stdin })) {
  const { method, id, params, result } = JSON.parse(line);
  if (method === "initialize") {
    send({ id, result: { protocolVersion: 1, agentCapabilities: { mcpCapabilities: { http: !process.argv.includes("no-http") } } } });
  } else if (method === "session/new") {
    const [server] = params.mcpServers;
    if (client) await client.close();
    client = new Client({ name: "acp-fixture", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(server.url), {
      requestInit: { headers: { Authorization: server.headers[0].value } },
    }));
    sessionId = "fixture-" + Math.random();
    turns = 0;
    send({ id, result: { sessionId } });
  } else if (method === "session/prompt") {
    if (params.sessionId !== sessionId) throw Error("Wrong chat");
    pending = id;
    const text = params.prompt[0].text;
    if (text === "wait") continue;
    if (text.startsWith("Read attachment")) {
      const attachment = text.match(/read_attachment with id ([a-f0-9-]+)/)?.[1];
      const reply = await client.callTool({ name: "read_attachment", arguments: { id: attachment } });
      if (!JSON.parse(reply.content[0].text).content.length) throw Error("Empty attachment");
      update({sessionUpdate:"agent_message_chunk",content:{type:"text",text:"Received selection"}});
      send({ id, result: { stopReason: "end_turn" } });
      continue;
    }
    if (text === "permission") {
      send({ id: "check", method: "session/request_permission", params: { sessionId,
        toolCall: { toolCallId: "fixture", title: "Fixture action" },
        options: [{ optionId: "allow", kind: "allow_once", name: "Allow once" }] } });
      continue;
    }
    if (text === "Read fixture") {
      update({sessionUpdate:"tool_call",toolCallId:"read-"+turns,title:"get_document",status:"in_progress"});
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    const reply = await client.callTool({name:"get_document",arguments:{}});
    const { title } = JSON.parse(reply.content[0].text);
    update({sessionUpdate:"tool_call",toolCallId:"read-"+turns,title:"get_document",status:"completed"});
    for (const chunk of [title, " " + ++turns])
      update({sessionUpdate:"agent_message_chunk",content:{type:"text",text:chunk}});
    if (text === "Read fixture") await new Promise(resolve => setTimeout(resolve, 200));
    send({ id, result: { stopReason: "end_turn" } });
  } else if (method === "session/cancel") {
    send({ id: pending, result: { stopReason: "cancelled" } });
  } else if (id === "check" && result.outcome.outcome === "cancelled") {
    send({ id: pending, result: { stopReason: "end_turn" } });
  }
}
