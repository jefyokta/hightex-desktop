export const clients = {
  codex: "Codex CLI",
  claude: "Claude Code",
  gemini: "Gemini CLI",
  copilot: "GitHub Copilot CLI",
  opencode: "OpenCode",
  vscode: "VS Code · Copilot",
  vscodeLocal: "VS Code · Local (legacy)",
  cursor: "Cursor",
} as const;

export type ClientId = keyof typeof clients;
export type Shell = "unix" | "powershell";

const variable = "HIGHTEX_MCP_TOKEN";
const bearer = "Bearer ${HIGHTEX_MCP_TOKEN}";
const header = "Authorization: " + bearer;

// The token is pasted at a hidden prompt. Keep it out of the command,
// command-line arguments, shell history and persistent client settings.
function launch(command: string, shell: Shell) {
  if (shell === "powershell") {
    const env = "$env:" + variable;
    return `& { $old = ${env}; try { ${env} = [System.Net.NetworkCredential]::new('', (Read-Host 'HighTex token' -AsSecureString)).Password; if (${env}) { ${command} } } finally { ${env} = $old } }`;
  }
  return `(printf 'HighTex token: ' && IFS= read -rs ${variable} && printf '\\n' && [ -n "$${variable}" ] && export ${variable} && ${command})`;
}

/** Only the loopback URL crosses this boundary. No session credentials. */
export function clientSetup(id: ClientId, url: string, shell: Shell) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/.test(url))
    throw Error("Invalid HighTex MCP endpoint");

  switch (id) {
    case "vscode":
      return {
        config: JSON.stringify({
          mcpServers: { hightex: { type: "http", url, headers: { Authorization: bearer }, tools: ["*"] } },
        }, null, 2),
        configHint: "writing.vscode",
        launch: launch("code .", shell),
        launchHint: "writing.vscodeLaunch",
      } as const;
    case "vscodeLocal":
      return {
        config: JSON.stringify({
          inputs: [{ id: "hightex-token", type: "promptString", description: "HighTex token", password: true }],
          servers: { hightex: { type: "http", url, headers: { Authorization: "Bearer ${input:hightex-token}" } } },
        }, null, 2),
        configHint: "writing.vscodeLocal",
      } as const;
    case "cursor":
      return {
        config: JSON.stringify({
          mcpServers: { hightex: { url, headers: { Authorization: "Bearer ${env:HIGHTEX_MCP_TOKEN}" } } },
        }, null, 2),
        launch: launch("cursor .", shell),
        configHint: "writing.cursor",
        launchHint: "writing.cursorLaunch",
      } as const;
    case "codex":
      return {
        register: `codex mcp add hightex --url ${url} --bearer-token-env-var ${variable}`,
        launch: launch("codex", shell),
      };
    case "claude":
      return {
        register: `claude mcp add --transport http --scope local hightex ${url} --header '${header}'`,
        launch: launch("claude", shell),
      };
    case "gemini":
      return {
        register: `gemini mcp add --scope user --transport http --header '${header}' hightex ${url}`,
        launch: launch("gemini", shell),
      };
    case "copilot":
      return {
        register: `copilot mcp add --transport http --header '${header}' hightex ${url}`,
        launch: launch("copilot", shell),
      };
    case "opencode":
      return {
        register: `opencode mcp add hightex --global --url ${url} --header 'Authorization=Bearer {env:HIGHTEX_MCP_TOKEN}'`,
        launch: launch("opencode", shell),
      };
  }
}
