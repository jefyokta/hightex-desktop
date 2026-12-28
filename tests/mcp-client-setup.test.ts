import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { clientSetup, clients, type ClientId } from "../src/mcp/client-setup";

const url = "http://127.0.0.1:48213/mcp";
const ids = Object.keys(clients) as ClientId[];

test("interactive clients receive only the endpoint on loopback or HTTPS, never on LAN HTTP", () => {
  for (const id of ids) {
    for (const endpoint of [url, "https://localhost:23122/mcp", "https://192.168.1.7:23122/mcp"]) {
      const setup = clientSetup(id, endpoint, "unix");
      expect(setup.register ?? setup.config!).toContain(endpoint);
      expect(JSON.stringify(setup)).not.toMatch(/Authorization|TOKEN|bearer|inputs|headers/i);
      expect(setup.launch).toBeUndefined();
    }
    const lan = clientSetup(id, "http://192.168.1.7:23121/mcp", "unix");
    expect(lan.register ?? lan.config!).toMatch(/HIGHTEX_MCP_TOKEN|hightex-token/);
  }
  const copilot = JSON.parse(clientSetup("vscode", url, "unix").config!);
  expect(copilot.mcpServers.hightex).toEqual({ type: "http", url, tools: ["*"] });
});

test("manual setup snippets use the active endpoint and a credential reference", () => {
  for (const id of ids) {
    const setup = clientSetup(id, url, "unix", true);
    const value = setup.register ?? setup.config!;
    expect(value).toContain(url);
    expect(value).toContain(id === "vscodeLocal" ? "input:hightex-token" : "HIGHTEX_MCP_TOKEN");
    if (id !== "vscodeLocal") {
      const launch = clientSetup(id, url, "powershell", true).launch!;
      expect(launch).toContain("-AsSecureString");
      expect(launch).toContain("finally { $env:HIGHTEX_MCP_TOKEN = $old }");
    }
  }
  expect(() => clientSetup("codex", url + " && unexpected", "unix")).toThrow();
  expect(() => clientSetup("codex", "https://example.org/mcp", "unix")).toThrow();
});

test("editor configurations use their respective HTTP server and input formats", () => {
  const vscode = JSON.parse(clientSetup("vscode", url, "unix", true).config!);
  expect(vscode).toEqual({
    mcpServers: { hightex: { type: "http", url, headers: { Authorization: "Bearer ${HIGHTEX_MCP_TOKEN}" }, tools: ["*"] } },
  });
  expect(clientSetup("vscode", url, "powershell", true).launch).toContain("code .");
  const local = clientSetup("vscodeLocal", url, "unix", true);
  expect(local.launch).toBeUndefined();
  const editor = JSON.parse(local.config!);
  expect(editor.inputs[0]).toMatchObject({ type: "promptString", password: true, id: "hightex-token" });
  expect(editor.servers.hightex).toEqual({
    type: "http", url, headers: { Authorization: "Bearer ${input:hightex-token}" },
  });
  const cursor = JSON.parse(clientSetup("cursor", url, "unix", true).config!);
  expect(cursor.mcpServers.hightex).toEqual({ url, headers: { Authorization: "Bearer ${env:HIGHTEX_MCP_TOKEN}" } });
});

for (const shell of ["/bin/bash", "/bin/zsh"]) {
  test.skipIf(!existsSync(shell))(shell + " preserves header references and isolates the prompted token", () => {
    for (const id of ids) {
      const { register, launch } = clientSetup(id, url, "unix", true);
      if (!launch) continue;
      const run = (script: string) => spawnSync(shell, ["-c", script], {
        input: "demo-session-token\n", encoding: "utf8",
        env: { PATH: "/usr/bin:/bin", HIGHTEX_MCP_TOKEN: "outer-value", APP_ROOT: "", VITE_PUBLIC: "" },
      });
      if (register) {
        const result = run(`${id}() { printf '%s\\n' "$@"; }; ${register}`);
        expect(result.status).toBe(0);
        const args = result.stdout.split("\n");
        expect(args).toContain(url);
        expect(args).not.toContain("outer-value");
        expect(args).toContain(id === "codex" ? "HIGHTEX_MCP_TOKEN" :
          id === "opencode" ? "Authorization=Bearer {env:HIGHTEX_MCP_TOKEN}" :
          "Authorization: Bearer ${HIGHTEX_MCP_TOKEN}");
      }
      const command = id === "vscode" ? "code" : id;
      const launched = run(`${command}() { test "$HIGHTEX_MCP_TOKEN" = "demo-session-token" && printf 'started'; }
${launch} && test "$HIGHTEX_MCP_TOKEN" = "outer-value"`);
      expect(launched.status).toBe(0);
      expect(launched.stdout).toContain("started");
      expect(launched.stdout).not.toContain("demo-session-token");
    }
  });
}
