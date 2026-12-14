import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function fixture() {
  type Handler = (...args: unknown[]) => unknown;
  const handlers = new Map<string, Handler>();
  const signals: AbortSignal[] = [];
  let finish!: () => void;
  const delayed = new Promise<void>(resolve => { finish = resolve; });
  class Printer {
    async capture(input: string, signal: AbortSignal) {
      signals.push(signal);
      if (input === "slow") await delayed;
      if (input === "fail") throw Error("preview_failed");
      if (input === "timeout") throw Error("pdf_timeout");
      return { snapshot: input };
    }
    async export(_: string, payload: { snapshot: string }) {
      return payload.snapshot;
    }
  }
  const modules: Record<string, unknown> = {
    "../utilities/ipc-main": { IPCMain: { handle: (name: string, fn: Handler) => handlers.set(name, fn) } },
    "../service/snapshot-pdf-service": { SnapshotPDFService: Printer },
    "../service/logger-service": { LoggerService: { write: () => {} } },
  };
  const sandbox = {
    AbortController,
    Error,
    exports: {} as typeof import("../electron/handlers/snapshot-preview-handlers"),
    require: (name: string) => modules[name],
  };
  const source = readFileSync(new URL("../electron/handlers/snapshot-preview-handlers.ts", import.meta.url), "utf8");
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, sandbox);
  sandbox.exports.SnapshotPreviewHandlers.register();
  const window = () => {
    const sender = Object.assign(new EventEmitter(), { mainFrame: {} });
    const invoke = (name: string, key: string) =>
      handlers.get("hightex:snapshot:" + name)!({ sender, senderFrame: sender.mainFrame }, key, key);
    return { sender, invoke };
  };
  return { window, signals, finish };
}

test("a late capture and stale release cannot replace or invalidate another revision", async () => {
  const { window, signals, finish } = fixture();
  const { invoke } = window();
  const pending = invoke("preview", "slow");
  await invoke("preview", "current");
  expect(signals[0].aborted).toBe(true);
  finish();
  expect(await pending).toHaveProperty("error");
  invoke("release", "slow");
  expect(await invoke("pdf", "slow")).toEqual({ error: "session_changed" });
  expect(await window().invoke("pdf", "current")).toEqual({ error: "session_changed" });
  expect(await invoke("pdf", "current")).toBe("current");
});

test("close, renderer failure, release and top-level navigation dispose the session", async () => {
  const { window, signals } = fixture();
  for (const event of ["destroyed", "render-process-gone", "release", "did-start-navigation"]) {
    const { sender, invoke } = window();
    await invoke("preview", event);
    sender.emit("did-start-navigation", {}, "", false, false);
    expect(await invoke("pdf", event)).toBe(event);
    if (event === "release") invoke("release", event);
    else sender.emit(event, {}, "", false, true);
    expect(signals[signals.length - 1]?.aborted).toBe(true);
    expect(sender.eventNames()).toHaveLength(0);
    expect(await invoke("pdf", event)).toEqual({ error: "session_changed" });
  }
});

test("a failed or timed-out capture releases the session and its listeners", async () => {
  const { window, signals } = fixture();
  for (const failure of ["fail", "timeout"]) {
    const { sender, invoke } = window();
    expect(await invoke("preview", failure)).toEqual({ error: failure === "fail" ? "preview_failed" : "pdf_timeout" });
    expect(signals[signals.length - 1]?.aborted).toBe(true);
    expect(sender.eventNames()).toHaveLength(0);
    expect(await invoke("pdf", failure)).toEqual({ error: "session_changed" });
  }
});
