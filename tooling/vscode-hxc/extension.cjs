"use strict";

const vscode = require("vscode");
const { spawn } = require("node:child_process");
const { existsSync, mkdirSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { basename, dirname } = require("node:path");
const readline = require("node:readline");
const { LivePanel, openPanel } = require("./live-panel.cjs");
const lib = require("./lib.cjs");

const IDENTITY_KEY_PREFIX = "hightexHxc.identity:";
const DOCUMENT_ID_KEY = "hightexHxc.documentId";
const LAST_PREVIEW_KEY = "hightexHxc.lastPreview";

let output;
let diagnostics;
let statusItem;
let previewSession;
let previewSessionCounter = 0;
let validateRunCounter = 0;

function activate(context) {
  output = vscode.window.createOutputChannel("HighTex HXC");
  diagnostics = vscode.languages.createDiagnosticCollection("hightex-hxc");
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  setStatusIdle();
  statusItem.show();
  context.subscriptions.push(output, diagnostics, statusItem);

  registerCommand(context, "hightexHxc.validate", "validate", (uri) => runValidate(context, uri));
  registerCommand(context, "hightexHxc.startPreview", "preview", (uri) =>
    runStartPreview(context, uri),
  );
  registerCommand(context, "hightexHxc.stopPreview", "stop preview", () => {
    if (!stopPreviewProcess()) {
      vscode.window.showInformationMessage("HXC live preview is not running.");
    }
  });
  registerCommand(context, "hightexHxc.openPreview", "open preview", () =>
    openLatestPreview(context),
  );
}

function deactivate() {
  stopPreviewProcess({ silent: true });
}

function registerCommand(context, id, label, handler) {
  context.subscriptions.push(
    vscode.commands.registerCommand(id, async (...args) => {
      try {
        await handler(...args);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        output?.appendLine(`[error] ${message}`);
        vscode.window.showErrorMessage(`HXC ${label}: ${message}`);
      }
    }),
  );
}

function getSettings() {
  const config = vscode.workspace.getConfiguration("hightexHxc");
  return {
    mode: config.get("previewMode") === "pdf" ? "pdf" : "html",
    bunPath: String(config.get("bunPath") ?? "bun").trim() || "bun",
    cliPath: String(config.get("cliPath") ?? "").trim(),
    openPreviewAfterRender: config.get("openPreviewAfterRender") !== false,
  };
}

function workspacePaths() {
  return (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
}

function cliConfig() {
  const settings = getSettings();
  const cliPath = lib.resolveCliPath(settings.cliPath, workspacePaths(), __dirname);
  return { settings, cliPath };
}

function cwdForSource(source, cliPath) {
  const workspace = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(source.source));
  if (workspace) return workspace.uri.fsPath;
  return dirname(cliPath);
}

async function chooseSource(targetUri) {
  const workspaces = workspacePaths();
  if (targetUri && targetUri.fsPath) {
    const info = lib.detectSource(targetUri.fsPath, workspaces);
    if (info) return info;
    vscode.window.showErrorMessage(
      "Selected path is not an HXC source folder or .hxc archive.",
    );
    return undefined;
  }
  const active = vscode.window.activeTextEditor;
  if (active && active.document.uri.scheme === "file") {
    const info = lib.detectSource(active.document.fileName, workspaces);
    if (info) return info;
  }
  const candidates = workspaces.filter((folder) => lib.detectSource(folder, workspaces));
  if (candidates.length === 1) return lib.detectSource(candidates[0], workspaces);
  if (candidates.length > 1) {
    const picked = await vscode.window.showQuickPick(
      candidates.map((folder) => ({
        label: basename(folder) || folder,
        description: folder,
        folder,
      })),
      { placeHolder: "Select an HXC source folder" },
    );
    if (!picked) return undefined;
    return lib.detectSource(picked.folder, workspaces);
  }
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    openLabel: "Select HXC Source Folder",
  });
  if (!picked || !picked.length) return undefined;
  const info = lib.detectSource(picked[0].fsPath, workspaces);
  if (!info) {
    vscode.window.showErrorMessage("Selected folder does not contain format.json.");
    return undefined;
  }
  return info;
}

async function promptIdentity(context, source) {
  if (!source.needsIdentity) return {};
  const key = `${IDENTITY_KEY_PREFIX}${source.source}`;
  const saved = context.workspaceState.get(key) || {};

  const category = await vscode.window.showInputBox({
    title: "HXC Category ID",
    prompt: "Numeric category ID for this source folder",
    value: saved.categoryId !== undefined ? String(saved.categoryId) : "",
    ignoreFocusOut: true,
    validateInput: (value) =>
      lib.isValidCategory(value) ? undefined : "Enter a positive integer category ID",
  });
  if (category === undefined) return undefined;

  const version = await vscode.window.showInputBox({
    title: "HXC Resource Version",
    prompt: "Resource version for the preview archive",
    value: saved.resourceVersion || lib.DEFAULT_VERSION,
    ignoreFocusOut: true,
    validateInput: (value) =>
      String(value ?? "").trim() ? undefined : "Enter a resource version",
  });
  if (version === undefined) return undefined;

  const minDesktop = await vscode.window.showInputBox({
    title: "HXC Minimum Desktop Version (optional)",
    prompt: "Leave empty unless the package requires a minimum Desktop version",
    value: saved.minDesktopVersion || "",
    ignoreFocusOut: true,
    validateInput: (value) => {
      const text = String(value ?? "").trim();
      return !text || lib.isValidMinDesktop(text)
        ? undefined
        : "Use MAJOR.MINOR.PATCH, for example 1.12.0";
    },
  });
  if (minDesktop === undefined) return undefined;

  const identity = {
    categoryId: Number(String(category).trim()),
    resourceVersion: String(version).trim(),
  };
  if (String(minDesktop).trim()) identity.minDesktopVersion = String(minDesktop).trim();
  await context.workspaceState.update(key, identity);
  return identity;
}

function workspaceCwd(cliPath) {
  const workspaces = workspacePaths();
  if (workspaces.length) return workspaces[0];
  return dirname(cliPath);
}

async function listDocuments(settings, cliPath) {
  const args = lib.buildDocumentsArgs({ json: true });
  output.appendLine(`> ${settings.bunPath} ${cliPath} ${args.join(" ")}`);
  const result = await runCli(settings, cliPath, args, workspaceCwd(cliPath));
  if (result.error) {
    return {
      error: `Could not start Bun (${settings.bunPath}): ${result.error.message}. Set hightexHxc.bunPath.`,
    };
  }
  const stderr = String(result.stderr ?? "").trim();
  if (stderr) logLines(stderr);
  const parsed = lib.parseDocumentsOutput(result.stdout);
  if (result.code === 0 && parsed.ok === true) return { documents: parsed.documents };
  const message =
    parsed.error?.message ||
    stderr ||
    `hxc documents failed (exit ${result.code ?? "?"})`;
  return { error: message };
}

async function saveDocumentId(context, documentId) {
  await context.workspaceState.update(DOCUMENT_ID_KEY, documentId);
  return documentId;
}

async function promptDocumentIdManually(context, saved, discoveryError) {
  const value = await vscode.window.showInputBox({
    title: "HXC Preview Document ID",
    prompt: discoveryError
      ? "Could not read documents from HighTex Desktop; enter a document ID manually"
      : "Enter a document ID from the HighTex Desktop workspace",
    value: saved,
    ignoreFocusOut: true,
    validateInput: (text) => (String(text ?? "").trim() ? undefined : "Enter a document ID"),
  });
  if (value === undefined) return undefined;
  return await saveDocumentId(context, value.trim());
}

async function promptDocumentId(context, settings, cliPath) {
  const saved = String(context.workspaceState.get(DOCUMENT_ID_KEY) || "").trim();
  let documents = [];
  let discoveryError;
  try {
    const discovered = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Window, title: "HXC: Reading HighTex documents..." },
      () => listDocuments(settings, cliPath),
    );
    if (discovered.documents) documents = lib.sortDocuments(discovered.documents);
    else discoveryError = discovered.error || "Could not read documents";
  } catch (error) {
    discoveryError = error instanceof Error ? error.message : String(error);
  }
  if (discoveryError) {
    output.appendLine(`Could not list HighTex documents: ${discoveryError}`);
  }
  if (documents.length) {
    if (saved) {
      const index = documents.findIndex((document) => document.id === saved);
      if (index > 0) {
        const [recent] = documents.splice(index, 1);
        documents.unshift(recent);
      }
    }
    const items = documents.map((document) => ({
      label: document.title || "Untitled",
      description: document.id === saved ? `${document.id} · last used` : document.id,
      documentId: document.id,
    }));
    items.push({
      label: "Enter document ID manually…",
      description: "Type an ID instead of choosing from the Desktop workspace",
      manual: true,
    });
    const picked = await vscode.window.showQuickPick(items, {
      title: "HXC Preview Document",
      placeHolder: "Select a HighTex Desktop document to render",
      matchOnDescription: true,
      ignoreFocusOut: true,
    });
    if (!picked) return undefined;
    if (!picked.manual) return await saveDocumentId(context, picked.documentId);
  }
  return await promptDocumentIdManually(context, saved, discoveryError);
}

function runCli(settings, cliPath, args, cwd) {
  return new Promise((resolveResult) => {
    let child;
    try {
      child = spawn(settings.bunPath, [cliPath, ...args], { cwd, shell: false });
    } catch (error) {
      resolveResult({ error });
      return;
    }
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolveResult(value);
    };
    child.stdout?.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.once("error", (error) => finish({ error }));
    child.once("close", (code, signal) => finish({ code, signal, stdout, stderr }));
  });
}

function logLines(text) {
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (line.trim()) output.appendLine(line);
  }
}

async function runValidate(context, targetUri) {
  const source = await chooseSource(targetUri);
  if (!source) return;
  const identity = await promptIdentity(context, source);
  if (identity === undefined) return;
  const { settings, cliPath } = cliConfig();
  const runId = ++validateRunCounter;
  const args = lib.buildValidateArgs({
    source: source.source,
    needsIdentity: source.needsIdentity,
    identity,
    json: true,
  });
  diagnostics.clear();
  output.appendLine(`> ${settings.bunPath} ${cliPath} ${args.join(" ")}`);
  const result = await runCli(settings, cliPath, args, cwdForSource(source, cliPath));
  if (runId !== validateRunCounter) return;

  if (result.error) {
    const message = `Could not start Bun (${settings.bunPath}): ${result.error.message}. Set hightexHxc.bunPath.`;
    output.appendLine(message);
    output.show(true);
    vscode.window.showErrorMessage(message);
    return;
  }

  const stderr = String(result.stderr ?? "").trim();
  if (stderr) logLines(stderr);
  if (result.code === 2) {
    output.show(true);
    vscode.window.showErrorMessage(stderr || "HXC validation usage error");
    return;
  }

  const parsed = lib.parseValidateOutput(result.stdout);
  if (result.code === 0 && parsed.ok === true) {
    const summary = `HXC OK: category ${parsed.categoryId}@${parsed.resourceVersion} sha256:${parsed.digest}`;
    output.appendLine(summary);
    vscode.window.showInformationMessage(summary);
    return;
  }

  publishDiagnostics(parsed, source);

  const message =
    parsed.error?.message || stderr || `HXC validation failed (exit ${result.code ?? "?"})`;
  if (parsed.raw) output.appendLine(message);
  output.show(true);
  vscode.window.showErrorMessage(message);
}

function publishDiagnostics(parsed, source) {
  if (!parsed.raw) {
    for (const entry of lib.diagnosticsFromResult(parsed, source)) {
      output.appendLine(entry.message);
      if (!entry.filePath) continue;
      const diagnostic = new vscode.Diagnostic(
        new vscode.Range(0, 0, 0, 0),
        entry.message,
        vscode.DiagnosticSeverity.Error,
      );
      diagnostic.source = "HighTex HXC";
      diagnostics.set(vscode.Uri.file(entry.filePath), [diagnostic]);
    }
  }
}

async function runStartPreview(context, targetUri) {
  const source = await chooseSource(targetUri);
  if (!source) return;
  const identity = await promptIdentity(context, source);
  if (identity === undefined) return;
  const { settings, cliPath } = cliConfig();
  const documentId = await promptDocumentId(context, settings, cliPath);
  if (documentId === undefined) return;
  const watermarkChoice = await vscode.window.showQuickPick(
    [
      {
        label: "Without watermark",
        description: "Render the HXC preview without the HighTex watermark.",
        watermark: false,
      },
      {
        label: "With HighTex watermark",
        description: "Render the preview with the watermark and set print.watermarked to true.",
        watermark: true,
      },
    ],
    {
      title: "HXC Preview Watermark",
      placeHolder: "Choose whether this live preview should include a watermark",
      ignoreFocusOut: true,
    },
  );
  if (!watermarkChoice) return;
  const outputPath = lib.previewOutPath(tmpdir(), source.source, documentId, source.kind, settings.mode);
  mkdirSync(dirname(outputPath), { recursive: true });
  stopPreviewProcess({ silent: true });

  const args = lib.buildDevArgs({
    source: source.source,
    needsIdentity: source.needsIdentity,
    identity,
    documentId,
    preview: settings.mode,
    out: outputPath,
    watermark: watermarkChoice.watermark,
  });
  await context.workspaceState.update(LAST_PREVIEW_KEY, {
    source: source.source,
    kind: source.kind,
    mode: settings.mode,
    documentId,
  });
  output.appendLine(`> ${settings.bunPath} ${cliPath} ${args.join(" ")}`);

  let child;
  try {
    child = spawn(settings.bunPath, [cliPath, ...args], {
      cwd: cwdForSource(source, cliPath),
      shell: false,
    });
  } catch (error) {
    const message = `Could not start Bun (${settings.bunPath}): ${error instanceof Error ? error.message : String(error)}. Set hightexHxc.bunPath.`;
    output.appendLine(message);
    vscode.window.showErrorMessage(message);
    return;
  }

  const session = {
    id: ++previewSessionCounter,
    child,
    source,
    documentId,
    outputPath,
    latestPath: outputPath,
    opened: false,
    stopping: false,
  };
  previewSession = session;
  setStatusWatching(documentId, source.source, outputPath);
  if (settings.mode === "html") {
    const status = (label, error) => {
      const icon = label === "Live" ? "eye" : error ? "error" : "sync~spin";
      statusItem.text = `$(${icon}) HXC: ${label}`;
      if (error || label === "Live") diagnostics.clear();
      if (error) publishDiagnostics({ error }, source);
    };
    session.live = new LivePanel(vscode, session, {
      status, openPdf: openPreviewInEditor, log: line => output.appendLine(line),
    });
    status("Connecting");
    if (settings.openPreviewAfterRender) session.live.show();
  }

  if (child.stdout) {
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      if (previewSession !== session) return;
      output.appendLine(line);
      if (session.live) {
        session.live.receive(line).catch(error => output.appendLine(error.message));
        return;
      }
      const parsed = lib.parseDevLine(line);
      if (parsed.type === "saved") {
        session.latestPath = parsed.path;
        if (settings.openPreviewAfterRender && !session.opened) {
          session.opened = true;
          openPreviewInEditor(parsed.path).catch((error) => {
            output.appendLine(
              `[error] Could not open preview in VS Code: ${error instanceof Error ? error.message : String(error)}`,
            );
          });
        }
      }
    });
  }
  if (child.stderr) {
    readline.createInterface({ input: child.stderr }).on("line", (line) => {
      output.appendLine(line);
    });
  }

  child.once("error", (error) => {
    const message = `Could not start HXC preview: ${error.message}. Check hightexHxc.bunPath.`;
    output.appendLine(message);
    if (previewSession === session) {
      session.live?.dispose();
      previewSession = undefined;
      setStatusIdle();
    }
    if (!session.stopping) vscode.window.showErrorMessage(message);
  });

  child.once("close", (code, signal) => {
    if (previewSession !== session) return;
    session.live?.dispose();
    previewSession = undefined;
    setStatusIdle();
    if (session.stopping) return;
    const message = `HXC preview stopped (${code !== null && code !== undefined ? `exit ${code}` : `signal ${signal}`}).`;
    output.appendLine(message);
    if (code) {
      output.show(true);
      vscode.window.showErrorMessage(message);
    }
  });
}

function stopPreviewProcess({ silent = false } = {}) {
  if (!previewSession) return false;
  const session = previewSession;
  previewSession = undefined;
  session.stopping = true;
  session.live?.dispose();
  try {
    session.child.kill();
  } catch {}
  setStatusIdle();
  if (!silent) output?.appendLine("Stopped HXC live preview.");
  return true;
}

async function openPreviewInEditor(previewPath) {
  await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(previewPath), {
    preview: false,
  });
}

async function openLatestPreview(context) {
  if (previewSession?.live) return previewSession.live.show();
  let previewPath = previewSession?.latestPath || previewSession?.outputPath;
  if (!previewPath) {
    const last = context.workspaceState.get(LAST_PREVIEW_KEY);
    if (last && last.source && last.documentId) {
      try {
        previewPath = lib.previewOutPath(tmpdir(), last.source, last.documentId, last.kind, last.mode);
      } catch {
        previewPath = undefined;
      }
    }
  }
  if (!previewPath || !existsSync(previewPath)) {
    vscode.window.showInformationMessage("No HXC preview has been rendered yet.");
    return;
  }
  if (previewPath.endsWith(".json")) {
    const frame = JSON.parse(await require("node:fs/promises").readFile(previewPath, "utf8"));
    openPanel(vscode, frame);
    return;
  }
  await openPreviewInEditor(previewPath);
}

function setStatusWatching(documentId, sourcePath, outputPath) {
  if (!statusItem) return;
  statusItem.text = `$(sync~spin) HXC: Watching — ${documentId}`;
  statusItem.tooltip = `HighTex HXC live preview\nSource: ${sourcePath}\nOutput: ${outputPath}\nClick to open latest preview`;
  statusItem.command = "hightexHxc.openPreview";
  statusItem.show();
}

function setStatusIdle() {
  if (!statusItem) return;
  statusItem.text = "HXC: Idle";
  statusItem.tooltip = "HighTex HXC";
  statusItem.command = "hightexHxc.openPreview";
}

module.exports = { activate, deactivate };
