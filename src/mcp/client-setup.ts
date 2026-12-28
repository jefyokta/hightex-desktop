import { privateIPv4 } from "../../shared/mcp";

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

// A hidden prompt keeps the token out of commands, process arguments, shell history and client settings.
function launch(command: string, shell: Shell) {
  if (shell === "powershell") {
    const env = "$env:" + variable;
    return `& { $old = ${env}; try { ${env} = [System.Net.NetworkCredential]::new('', (Read-Host 'HighTex token' -AsSecureString)).Password; if (${env}) { ${command} } } finally { ${env} = $old } }`;
  }
  return `(printf 'HighTex token: ' && IFS= read -rs ${variable} && printf '\\n' && [ -n "$${variable}" ] && export ${variable} && ${command})`;
}

export function supportsOAuth(url: string) {
  return url.startsWith("https://") || url.startsWith("http://127.0.0.1:");
}

export function clientSetup(id: ClientId, url: string, shell: Shell, manual = false) {
  const match = /^(https?):\/\/([\d.]+|localhost):(\d{1,5})\/mcp$/.exec(url);
  if (!match || +match[3] > 65535 || +match[3] === 0 ||
      !(match[1] === "http" && match[2] === "127.0.0.1" ||
        match[1] === "https" && match[2] === "localhost" || privateIPv4(match[2])))
    throw Error("Invalid HighTex MCP endpoint");

  if (!manual && supportsOAuth(url)) {
    switch (id) {
      case "vscode":
        return { config: JSON.stringify({ mcpServers: { hightex: { type: "http", url, tools: ["*"] } } }, null, 2),
          configHint: "writing.vscode" } as const;
      case "vscodeLocal":
        return { config: JSON.stringify({ servers: { hightex: { type: "http", url } } }, null, 2),
          configHint: "writing.vscodeLocal" } as const;
      case "cursor":
        return { config: JSON.stringify({ mcpServers: { hightex: { url } } }, null, 2),
          configHint: "writing.cursor" } as const;
      case "codex": return { register: `codex mcp add hightex --url ${url}` };
      case "claude": return { register: `claude mcp add --transport http --scope local hightex ${url}` };
      case "gemini": return { register: `gemini mcp add --scope user --transport http hightex ${url}` };
      case "copilot": return { register: `copilot mcp add --transport http hightex ${url}` };
      case "opencode": return { register: `opencode mcp add hightex --global --url ${url}` };
    }
  }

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
