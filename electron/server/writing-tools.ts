import { McpServer } from "@modelcontextprotocol/server";
import { allowsWritingTool, writingTools, type WritingCall, type WritingMode, type WritingReply } from "../../shared/writing";
import { instructionsFor, registerWritingGuide } from "./writing-guide";

export type Dispatch = (call: WritingCall) => Promise<WritingReply>;

export function writingRegistry(dispatch: Dispatch, mode: WritingMode = "interactive") {
  const server = new McpServer({ name: "hightex", version: "1.0.0" }, { instructions: instructionsFor(mode) });
  registerWritingGuide(server, mode);
  for (const name of Object.keys(writingTools) as Array<keyof typeof writingTools>) {
    if (!allowsWritingTool(mode, name)) continue;
    const [help, inputSchema] = writingTools[name];
    const description = mode === "workspace" && name === "evaluate_draft"
      ? "Validate and save to the working version. Poll get_draft_status until accepted or error."
      : help;
    server.registerTool(name, { description, inputSchema }, async (args: WritingCall["args"]) => {
      // The SDK has validated args with the exact schema registered under this name.
      const reply = await dispatch({ name, args } as WritingCall);
      if ("result" in reply && (name === "read_image" || name === "inspect_layout")) {
        const media = reply.result as { data?: string; mimeType?: string };
        if (media?.data && media.mimeType) {
          const { data, mimeType, ...metadata } = media;
          return { content: [
            { type: "text" as const, text: JSON.stringify({ ...metadata, mimeType }) },
            { type: "image" as const, mimeType, data },
          ] };
        }
      }
      return {
        isError: "error" in reply,
        content: [{ type: "text" as const, text: JSON.stringify("error" in reply ? reply : reply.result) }],
      };
    });
  }
  return server;
}
