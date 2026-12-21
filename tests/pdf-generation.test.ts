import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { loadSource } from "./helpers/load-source";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

async function serviceFixture(
  options: {
    timeout?: number;
    load?: (win: FakeWindow) => Promise<void>;
    flush?: () => Promise<void>;
    generate?: () => Promise<Uint8Array>;
  } = {},
) {
  const ipc = new EventEmitter();
  const windows: FakeWindow[] = [];
  const generated: { snapshot: EditorPDFSnapshot; signal: AbortSignal }[] = [];
  const previewHandlers = new Map<string, (...args: any[]) => unknown>();
  const bytes = new Uint8Array([37, 80, 68, 70]);
  class Window extends EventEmitter {
    destroyed = false;
    url = "";
    webContents = Object.assign(new EventEmitter(), {
      mainFrame: { processId: 1, routingId: windows.length + 1 },
      ipc: {
        handle: (channel: string, handler: (...args: any[]) => unknown) => {
          previewHandlers.set(channel, handler);
        },
      },
    });
    constructor() {
      super();
      windows.push(this);
    }
    async loadURL(url: string) {
      this.url = url;
      if (options.load) return options.load(this);
      publish(this);
    }
    isDestroyed() {
      return this.destroyed;
    }
    destroy() {
      this.destroyed = true;
      this.emit("closed");
    }
  }
  function publish(
    win: FakeWindow,
    payload?: DocumentDraftPrintPayload | string,
    sender = win,
  ) {
    const url = new URL(win.url);
    const request = url.searchParams.get("printRequest");
    const id = decodeURIComponent(url.pathname.split("/")[2]);
    ipc.emit(
      `page:${typeof payload === "string" ? "error" : "payload"}:${id}:${request}`,
      {
        sender: sender.webContents,
        senderFrame: sender.webContents.mainFrame,
      },
      payload ??
        ({
          kind: "document-draft",
          snapshot: {
            documentId: id,
            watermark: url.pathname.endsWith("/true")
              ? new Uint8Array([1])
              : undefined,
          },
        } as unknown as DocumentDraftPrintPayload),
    );
  }
  class Timeout extends Error {
    constructor({ timeout }: { timeout: number }) {
      super(`Export timeout ${timeout}ms`);
    }
  }
  const { PDFService } = loadSource<
    typeof import("../electron/service/pdf-service")
  >(
    new URL("../electron/service/pdf-service.ts", import.meta.url),
    {
      "node:fs/promises": {
        mkdir: async () => {},
        writeFile: async () => {},
      },
      "node:path": await import("node:path"),
      "node:crypto": await import("node:crypto"),
      electron: {
        BrowserWindow: Window,
        ipcMain: ipc,
        app: { getPath: () => "/tmp" },
      },
      "../main/application": {
        Application: {
          instance: {
            preloadEntry: "",
            resolveRendererUrl: (route: string) =>
              `https://fixture.test/${route}`,
          },
        },
      },
      "./logger-service": { LoggerService: { writeAsync: async () => {} } },
      "./config-service": {
        ConfigService: {
          get: () => ({
            export: {
              exportTimeout: options.timeout ?? 2000,
              saveFolder: "/tmp",
            },
          }),
        },
      },
      "@main/exception/export-timeout": { ExportTimeout: Timeout },
      "../windows/editor-window": {
        EditorWindow: { flush: options.flush ?? (async () => {}) },
      },
      "./editor-pdf-experimental-service": {
        EditorPDFExperimentalService: class {
          async generate(snapshot: EditorPDFSnapshot, signal: AbortSignal) {
            generated.push({ snapshot, signal });
            return options.generate ? options.generate() : bytes;
          }
        },
      },
    },
    { URLSearchParams, AbortSignal },
  );
  return {
    service: new PDFService(),
    PDFService,
    ipc,
    windows,
    generated,
    previewHandlers,
    bytes,
    publish,
  };
}

type FakeWindow = EventEmitter & {
  url: string;
  destroyed: boolean;
  webContents: EventEmitter & {
    mainFrame: { processId: number; routingId: number };
    ipc: { handle(channel: string, handler: (...args: any[]) => unknown): void };
  };
  destroy(): void;
};

async function until(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  throw new Error("Fixture did not reach expected state");
}

test("same-document exports accept only their own request and renderer, preserving unrelated listeners", async () => {
  const f = await serviceFixture({ load: async () => {} });
  const other = () => {};
  f.ipc.on("page:payload:doc", other);
  const a = f.service.generate("doc");
  const b = new f.PDFService(true).generate("doc");
  await until(
    () => f.windows.length === 2 && f.windows.every((win) => Boolean(win.url)),
  );
  const [first, second] = f.windows;
  expect(first.url).not.toBe(second.url);
  expect(second.url).toContain("/document/doc/print/true?");
  f.publish(first, undefined, second);
  await Promise.resolve();
  expect(f.generated).toHaveLength(0);
  f.publish(first);
  expect(await a).toBe(f.bytes);
  expect(f.generated).toHaveLength(1);
  expect(f.generated[0].snapshot.documentId).toBe("doc");
  expect(f.generated[0].snapshot.watermark).toBeUndefined();
  f.publish(second);
  expect(await b).toBe(f.bytes);
  expect(f.generated).toHaveLength(2);
  expect(f.generated[1].snapshot.watermark).toEqual(new Uint8Array([1]));
  expect(f.ipc.eventNames()).toEqual(["page:payload:doc"]);
  expect(
    f.windows.every(
      (win) =>
        win.destroyed && win.webContents.listenerCount("console-message") === 0,
    ),
  ).toBe(true);
});

test("renderer errors reject immediately even when page loading has not completed", async () => {
  const f = await serviceFixture({ load: () => new Promise(() => {}) });
  const generated = f.service.generate("doc");
  await until(() => Boolean(f.windows[0]?.url));
  f.publish(f.windows[0], "Unable to read aliases");
  await expect(generated).rejects.toThrow("Unable to read aliases");
  expect(f.windows[0].destroyed).toBe(true);
  expect(f.ipc.eventNames()).toEqual([]);
});

test("a failed print-view load cleans up its window and request listeners", async () => {
  const f = await serviceFixture({
    load: async () => {
      throw new Error("Navigation failed");
    },
  });
  await expect(f.service.generate("doc")).rejects.toThrow("Navigation failed");
  expect(f.windows[0].destroyed).toBe(true);
  expect(f.ipc.eventNames()).toEqual([]);
});

test("timeout also covers native generation and rejects export instead of returning cancellation", async () => {
  const f = await serviceFixture({
    timeout: 20,
    generate: () => new Promise(() => {}),
  });
  await expect(f.service.generate("doc")).rejects.toThrow("Export timeout");
  expect(f.windows[0].destroyed).toBe(true);
  expect(f.ipc.eventNames()).toEqual([]);
});

test("generation waits for pending editor saves before opening the print view", async () => {
  const gate = deferred<void>();
  const f = await serviceFixture({
    flush: () => gate.promise,
    load: async () => {},
  });
  const generated = f.service.generate("doc");
  await Promise.resolve();
  expect(f.windows).toEqual([]);
  gate.resolve();
  await until(() => Boolean(f.windows[0]?.url));
  f.publish(f.windows[0]);
  await generated;
  expect(f.windows).toHaveLength(1);
});

test("failed editor flush prevents generation", async () => {
  const f = await serviceFixture({
    flush: async () => {
      throw new Error("Editor is still loading");
    },
  });
  await expect(f.service.generate("doc")).rejects.toThrow(
    "Editor is still loading",
  );
  expect(f.windows).toEqual([]);
});

test("closing a print window before readiness rejects its request", async () => {
  const f = await serviceFixture({ load: async () => {} });
  const generated = f.service.generate("doc");
  await until(() => Boolean(f.windows[0]?.url));
  f.windows[0].destroy();
  await expect(generated).rejects.toThrow("Print window closed");
  expect(f.ipc.eventNames()).toEqual([]);
});

test("rejects a draft payload for another document or the wrong preview kind", async () => {
  const f = await serviceFixture({ load: async () => {} });
  const generated = f.service.generate("doc");
  await until(() => Boolean(f.windows[0]?.url));
  f.publish(f.windows[0], {
    kind: "document-draft",
    snapshot: { documentId: "other" },
  } as unknown as DocumentDraftPrintPayload);
  await expect(generated).rejects.toThrow(
    "Print view did not return the requested document snapshot",
  );
  expect(f.windows[0].destroyed).toBe(true);
  expect(f.generated).toHaveLength(0);

  const category = await serviceFixture({ load: async () => {} });
  const preview = category.service.generate("doc", undefined, {
    identity: { categoryId: 1 },
  } as unknown as CategoryPackageArchive);
  await until(() => Boolean(category.windows[0]?.url));
  category.publish(category.windows[0], {
    kind: "document-draft",
    snapshot: { documentId: "doc" },
  } as unknown as DocumentDraftPrintPayload);
  await expect(preview).rejects.toThrow(
    "HXC preview did not return the requested document snapshot",
  );
});

test("category preview binds the hidden window to the requested document package", async () => {
  const archive = {
    identity: { categoryId: 2 },
  } as unknown as CategoryPackageArchive;
  const f = await serviceFixture({ load: async () => {} });
  const generated = f.service.generate("doc", undefined, archive);
  await until(() => Boolean(f.windows[0]?.url));
  expect(f.windows[0].url).toContain("hxcPreview=1");
  const handler = f.previewHandlers.get("hightex:category-format:preview");
  expect(handler).toBeDefined();
  const win = f.windows[0];
  const request = new URL(win.url).searchParams.get("printRequest");
  expect(
    handler!(
      { senderFrame: win.webContents.mainFrame },
      request,
      "2",
    ),
  ).toBe(archive);
  expect(() =>
    handler!({ senderFrame: win.webContents.mainFrame }, request, "3"),
  ).toThrow("HXC preview does not match this document");
  expect(() =>
    handler!({ senderFrame: win.webContents.mainFrame }, "other", "2"),
  ).toThrow("HXC preview does not match this document");
  f.publish(win, {
    kind: "category-draft",
    snapshot: { documentId: "doc" },
  } as unknown as DocumentDraftPrintPayload);
  expect(await generated).toBe(f.bytes);
  expect(f.generated).toHaveLength(1);
});

test("print image readiness waits for decode and reports failed images", async () => {
  const { waitForPrintImages } =
    await import("../src/compiler/print-resources");
  const gate = deferred<void>();
  let ready = false;
  const root = {
    querySelectorAll: () => [
      { getAttribute: () => "blob:fixture", decode: () => gate.promise },
    ],
  } as unknown as ParentNode;
  const waiting = waitForPrintImages(root).then(() => {
    ready = true;
  });
  await Promise.resolve();
  expect(ready).toBe(false);
  gate.resolve();
  await waiting;
  expect(ready).toBe(true);
  const failed = {
    querySelectorAll: () => [
      {
        getAttribute: (name: string) =>
          name === "src" ? "blob:missing" : null,
        closest: () => null,
        decode: async () => {
          throw new Error("Decode failed");
        },
      },
    ],
  } as unknown as ParentNode;
  await expect(waitForPrintImages(failed)).rejects.toThrow(
    "Unable to load print image",
  );
});
