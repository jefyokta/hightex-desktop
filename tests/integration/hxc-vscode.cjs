// Run in an Extension Development Host with the isolated Electron fixture's output.
const vscode = require("vscode");
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");
const { join } = require("node:path");
const { PassThrough } = require("node:stream");

exports.run = async () => {
  const extension = vscode.extensions.getExtension("hightex.hightex-hxc");
  assert(extension);
  await extension.activate();
  const { LivePanel } = require(join(extension.extensionPath, "live-panel.cjs"));
  const events = [], commands = [];
  const stdin = new PassThrough();
  stdin.on("data", chunk => commands.push(JSON.parse(String(chunk))));
  const outputPath = process.env.HXC_FIXTURE_OUTPUT;
  const { revision, documentId } = JSON.parse(readFileSync(outputPath, "utf8"));
  assert.equal(documentId, "demo");
  const panel = new LivePanel(vscode, { documentId, child: { stdin }, outputPath }, {
    status: label => events.push(label),
    log: line => events.push(line),
    openPdf: () => assert.fail("Unexpected native print"),
  });
  const until = async (test, label) => {
    const deadline = Date.now() + 15000;
    while (!test()) {
      if (Date.now() > deadline) throw Error(label + " " + JSON.stringify(events));
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  };
  try {
    panel.show();
    await until(() => panel.ready, "Initialize webview");
    const frame = { type:"frame", revision, partial:false };
    await panel.receive(JSON.stringify({ ...frame, started: Date.now() }));
    await until(() => events.some(e => e.includes("[paint]")), "Paint document");
    assert(commands.some(e => e.type === "section"));
    await panel.receive(JSON.stringify({
      type:"error", revision:revision+1, error:{ message:"invalid-template" },
    }));
    await panel.receive(JSON.stringify(frame));
    assert.equal(panel.current.type, "error");
    assert.equal(panel.last.revision, revision);
    panel.panel.dispose();
    await until(() => !panel.panel, "Dispose");
    panel.show();
    await until(() => events.filter(e => e.includes("[paint]")).length === 2, "Reopen");
    console.log("HXC live panel passed", events);
  } finally {
    panel.dispose();
  }
};
