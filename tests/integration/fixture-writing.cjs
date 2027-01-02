const { app, ipcMain } = require("electron");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function transpile(file) {
  return ts.transpileModule(readFileSync(path.join(__dirname, "../..", file + ".ts"), "utf8"), {
    compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

// Substitute only the host's workspace/window registry and URL guard. The
// fixture page is served over loopback instead of a registered workspace URL.
function registerWritingHost(win, dir, afterCall, documentId = () => "fixture") {
  const bindings = {
    "../../transports/account-transport": {},
    "../service/session-service": { SessionService: {} },
    electron: { ...require("electron"), app: { getPath: () => dir, on: app.on.bind(app) }, dialog: {showMessageBox: async () => ({ response: 1 })} },
    "../workspaces/runtime": { WorkspaceRuntime: { profile: { id: "test", type:"local" } } },
    "../windows/editor-window": { EditorWindow: {
      getFromWindow: w => w === win && { document: { id: documentId() } },
      get: id => id === documentId() && win,
    } },
    "../utilities/ipc-main": { IPCMain: {
      handle: (name, handler) => ipcMain.handle(name, async (...args) => {
        const auth = await handler(...args);
        await afterCall?.(name, auth);
        return auth;
      }),
    } },
  };
  function load(file) {
    const exports = {};
    const dependency = name => bindings[name] ??
      (name.startsWith(".") ? load(path.join(path.dirname(file), name)) : require(name));
    new Function("exports", "require", transpile(file))(exports, dependency);
    return exports;
  }
  load("electron/handlers/writing-handler").registerWriting({}, 0);
}

module.exports = { registerWritingHost, transpile };
