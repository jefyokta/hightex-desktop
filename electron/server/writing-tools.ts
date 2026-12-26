import { McpServer } from "@modelcontextprotocol/server";
import { writingTools, type WritingCall, type WritingReply } from "../../shared/writing";
import { instructions, registerWritingGuide } from "./writing-guide";

export type Dispatch = (call: WritingCall) => Promise<WritingReply>;

export function writingRegistry(dispatch: Dispatch) {
  const server = new McpServer({ name: "hightex", version: "1.0.0" }, { instructions });
  registerWritingGuide(server);
  for (const name of Object.keys(writingTools) as Array<keyof typeof writingTools>) {
    const [description, inputSchema] = writingTools[name];
    server.registerTool(name, { description, inputSchema }, async (args: WritingCall["args"]) => {
      // The SDK has validated args with the exact schema registered under this name.
      const reply = await dispatch({ name, args } as WritingCall);
      return {
        isError: "error" in reply,
        content: [{ type: "text" as const, text: JSON.stringify("error" in reply ? reply : reply.result) }],
      };
    });
  }
  return server;
}
