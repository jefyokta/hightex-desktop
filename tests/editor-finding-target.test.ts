import { expect, test } from "bun:test";
import { loadSource } from "./helpers/load-source";
import {
  editorTargetRoute,
  isEditorDocumentPath,
} from "../src/workspaces/editor-navigation";

test("finding targets open the requested chapter, reuse the document window and reject foreign routes before delivery", async () => {
  const created: WindowFixture[] = [];
  class WindowFixture {
    loaded: string[] = [];
    sent: unknown[][] = [];
    minimized = true;
    shown = 0;
    focused = 0;
    webContents = {
      on() {},
      once() {},
      send: (...args: unknown[]) => this.sent.push(args),
    };
    constructor() {
      created.push(this);
    }
    on() {}
    once() {}
    isDestroyed() {
      return false;
    }
    isMinimized() {
      return this.minimized;
    }
    restore() {
      this.minimized = false;
    }
    show() {
      this.shown++;
    }
    focus() {
      this.focused++;
    }
    async loadURL(url: string) {
      this.loaded.push(url);
    }
  }
  const { EditorWindow } = loadSource<
    typeof import("../electron/windows/editor-window")
  >(
    new URL("../electron/windows/editor-window.ts", import.meta.url),
    {
      electron: { BrowserWindow: WindowFixture, ipcMain: { on() {} } },
      "node:crypto": {},
      fs: {},
      "./../main/application": {
        Application: {
          isDev: false,
          instance: {
            preloadEntry: "/fixture/preload.cjs",
            resolveRendererUrl: (route: string) =>
              `https://fixture.test/${route.replace(/^\//, "")}`,
          },
        },
      },
      "../utilities/archive-fingerprint": {},
      "../utilities/editor-close-guard": { EditorCloseGuard: class {} },
      "../service/config-service": {},
      "../service/logger-service": {},
      "../../src/locales/en.json": {},
      "../../src/locales/id.json": {},
      "../../src/workspaces/editor-navigation": {
        editorTargetRoute,
        isEditorDocumentPath,
      },
      "@hightex/importer": {},
      "../service/document-file-service": {},
    },
    { process: { platform: "darwin" } },
  );
  const route =
    "/document/local/2?diagnostic=scanner%3Adiagnostic%3A%7B%7D&request=first";
  await EditorWindow.open("local", undefined, route);
  expect(created).toHaveLength(1);
  expect(created[0].loaded).toEqual([`https://fixture.test${route}`]);
  await EditorWindow.open("local", undefined, route.replace("first", "second"));
  expect(created).toHaveLength(1);
  expect(created[0].sent).toEqual([
    ["application:navigate", route.replace("first", "second")],
  ]);
  expect(created[0].minimized).toBeFalse();
  expect(created[0].focused).toBe(1);
  await expect(
    EditorWindow.open("local", undefined, "/document/foreign/2"),
  ).rejects.toThrow("Invalid editor target");
  await expect(
    EditorWindow.open(
      "other",
      undefined,
      "https://foreign.test/document/other/2",
    ),
  ).rejects.toThrow("Invalid editor target");
  expect(created).toHaveLength(1);
  expect(created[0].sent).toHaveLength(1);
  await EditorWindow.open("local");
  expect(created[0].sent).toHaveLength(1);
});
