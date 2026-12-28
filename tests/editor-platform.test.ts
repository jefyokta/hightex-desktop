import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { loadIPCModule, loadSource } from "./helpers/load-source";

test("archive reads prefer a frame-local source and export honors an explicit dialog choice", async () => {
  const requests: unknown[][] = [];
  const frame = {
    parent: {
      document: {},
      config: { get: () => ({ export: { saveDialog: true, saveFolder: "/exports" } }) },
      hightex: { readFile: async () => [1] },
      ipcRenderer: {
        invoke: async (...args: unknown[]) => {
          requests.push(args);
          return { canceled: true };
        },
      },
    },
  };
  const { desktopSource, exportDocumentArchive } = loadSource<
    typeof import("../src/workspaces/editor/archives")
  >(new URL("../src/workspaces/editor/archives.ts", import.meta.url), {
    "@/hooks/use-ipc": loadIPCModule({ window: frame }),
  }, { Uint8Array });

  expect(await desktopSource.readArchive("file")).toEqual(new Uint8Array([1]));
  Object.assign(frame, { hightex: { readFile: async () => [2] } });
  const bytes = await desktopSource.readArchive("file");
  expect(bytes).toEqual(new Uint8Array([2]));
  expect(await exportDocumentArchive(bytes, "doc.hightex")).toEqual({ canceled: true });
  await exportDocumentArchive(bytes, "doc.hightex", false);
  expect(requests).toEqual([true, false].map(showDialog => [
    "hightex:export", bytes, "doc.hightex", { showDialog, defaultFolder: "/exports" },
  ]));
});

test("preload sends only the error payload and removes the exact registered listener", () => {
  const ipc = Object.assign(new EventEmitter(), { invoke: async () => undefined });
  const apis: Record<string, unknown> = {};
  loadSource(new URL("../electron/preload/index.ts", import.meta.url), {
    "./writing": {},
    electron: {
      ipcRenderer: ipc,
      contextBridge: {
        exposeInMainWorld: (name: string, api: unknown) => { apis[name] = api; },
      },
    },
  }, { process: { argv: [] }, queueMicrotask });
  const app = apis.application as Window["application"];
  const calls: unknown[][] = [];
  const stop = app.onError((...args) => { calls.push(args); });
  ipc.emit("error", { sender: "private" }, "failure");
  expect(calls).toEqual([["failure"]]);
  stop();
  expect(ipc.listenerCount("error")).toBe(0);
});

function clipboardFixture() {
  const writes: Record<string, Blob>[] = [];
  const texts: string[] = [];
  const png = new Blob(["converted"], { type: "image/png" });
  let closed = 0;
  const { editorClipboard } = loadSource<typeof import("../src/workspaces/editor/clipboard")>(
    new URL("../src/workspaces/editor/clipboard.ts", import.meta.url), {}, {
      navigator: {
        clipboard: {
          writeText: async (text: string) => { texts.push(text); },
          write: async ([item]: { data: Record<string, Blob> }[]) => { writes.push(item.data); },
        },
      },
      ClipboardItem: class { constructor(readonly data: Record<string, Blob>) {} },
      createImageBitmap: async () => ({ width: 4, height: 3, close: () => closed++ }),
      document: {
        createElement: () => ({
          getContext: () => ({ drawImage: () => {} }),
          toBlob: (receive: (blob: Blob) => void) => receive(png),
        }),
      },
    },
  );
  return { editorClipboard, texts, writes, png, closed: () => closed };
}

test("clipboard writes reference text and reuses an existing PNG without decoding", async () => {
  const fixture = clipboardFixture();
  await fixture.editorClipboard.writeText("@imageFigure[photo]");
  await fixture.editorClipboard.writeImage(fixture.png);
  expect(fixture.texts).toEqual(["@imageFigure[photo]"]);
  expect(fixture.writes[0]["image/png"]).toBe(fixture.png);
  expect(fixture.closed()).toBe(0);
});

test("clipboard converts other images to PNG and releases the bitmap", async () => {
  const fixture = clipboardFixture();
  await fixture.editorClipboard.writeImage(new Blob(["source"], { type: "image/webp" }));
  expect(fixture.writes[0]["image/png"]).toBe(fixture.png);
  expect(fixture.closed()).toBe(1);
});

test("unavailable clipboard rejects the copy operation", async () => {
  const { editorClipboard } = loadSource<typeof import("../src/workspaces/editor/clipboard")>(
    new URL("../src/workspaces/editor/clipboard.ts", import.meta.url), {}, { navigator: {} },
  );
  await expect(editorClipboard.writeText("example")).rejects.toThrow();
});
