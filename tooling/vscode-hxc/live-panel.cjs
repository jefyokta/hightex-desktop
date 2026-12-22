"use strict";

const { readFile } = require("node:fs/promises");
const { previewHtml } = require("./viewer.cjs");

function openPanel(vscode, frame) {
  const panel = vscode.window.createWebviewPanel(
    "hightexHxc.preview", frame ? "HXC · Last preview" : "HXC · Live preview",
    { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
    { enableScripts: true, enableCommandUris: false, localResourceRoots: [], retainContextWhenHidden: true },
  );
  if (frame) panel.webview.html = previewHtml(frame);
  return panel;
}

// The Bun child owns the source watcher. Closing the panel leaves that watcher
// running so Open Latest can attach to the same session and replay its state.
class LivePanel {
  constructor(vscode, session, callbacks) {
    this.vscode = vscode;
    this.session = session;
    this.callbacks = callbacks;
    this.revision = 0;
    this.sequence = 0;
    session.child.stdin.on("error", error => {
      if (!this.closed) this.fail({ message: error.message });
    });
  }

  show() {
    if (this.panel) return this.panel.reveal(undefined, true);
    const panel = this.panel = openPanel(this.vscode);
    panel.onDidDispose(() => {
      this.ready = false;
      this.panel = undefined;
    });
    panel.webview.onDidReceiveMessage(message => {
      if (this.closed || !message) return;
      if (message.type === "ready") {
        this.ready = true;
        if (this.last && this.current !== this.last) {
          // Let the saved page finish mounting before applying the current error.
          this.post({ ...this.last, started: undefined, followUp: this.current });
        } else if (this.current) this.post(this.current);
      } else if (message.type === "paint") {
        const kind = message.partial ? "section" : "document";
        this.callbacks.log(`[paint] ${kind} #${message.revision} ${message.elapsed} ms`);
      } else if (message.type === "render-error" && message.revision === this.revision) {
        this.fail({ message: message.message });
      } else if (message.type === "section" && typeof message.id === "string") {
        this.command({ type: "section", id: message.id });
      } else if (message.type === "refresh" || message.type === "pdf") {
        this.command({ type: message.type });
      }
    });
    panel.webview.html = previewHtml();
  }

  command(action) {
    const input = this.session.child.stdin;
    if (!this.closed && input.writable) input.write(JSON.stringify(action) + "\n");
  }

  post(message) {
    if (this.ready) void this.panel.webview.postMessage(message);
  }

  fail(error) {
    this.sequence++;
    this.callbacks.status("Error", error);
    this.current = { type: "error", revision: this.revision,
      message: [error.path, error.message, ...(error.causes ?? [])].filter(Boolean).join("\n") };
    this.post(this.current);
  }

  async receive(line) {
    let event;
    try { event = JSON.parse(line); } catch { return; }
    if (this.closed || !Number.isSafeInteger(event?.revision)) return;
    const { revision, type, partial } = event;
    if (type === "pdf") {
      const path = this.session.outputPath.replace(/\.json$/, ".pdf");
      if (event.path === path) await this.callbacks.openPdf(path);
    }
    if (this.closed || revision < this.revision) return;
    this.revision = revision;
    if (type === "error") return this.fail(event.error);
    if (type === "updating") {
      this.sequence++;
      this.callbacks.status("Updating");
      this.current = event;
    } else if (type === "frame") {
      const sequence = ++this.sequence;
      try {
        const file = this.session.outputPath + (partial ? ".partial" : "");
        const frame = JSON.parse(await readFile(file, "utf8"));
        if (this.closed || sequence !== this.sequence || revision !== frame.revision) return;
        if (frame.documentId !== this.session.documentId || frame.partial !== partial)
          throw Error("Unexpected preview document");
        this.current = { ...event, frame };
        if (!partial) {
          this.last = this.current;
          this.callbacks.status("Live");
        }
      } catch (error) {
        if (!this.closed && sequence === this.sequence) this.fail(error);
        return;
      }
    } else if (["pdf", "printing", "pdf-error"].includes(type)) {
      this.post({ type, revision, message: event.error?.message });
      return;
    } else return;
    this.post(this.current);
  }

  dispose() {
    this.closed = true;
    this.panel?.dispose();
  }
}

module.exports = { LivePanel, openPanel };
