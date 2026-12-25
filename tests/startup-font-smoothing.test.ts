import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { win32 } from "node:path";
import { windowsFontSmoothing } from "../electron/utilities/windows-font-smoothing";
import { loadSource } from "./helpers/load-source";
import id from "../src/locales/id.json";
import en from "../src/locales/en.json";

test.if(process.platform === "win32")("read the current Windows setting without changing it", async () => {
  expect(typeof (await windowsFontSmoothing("read"))).toBe("boolean");
}, 7000);

function fixture(options: {
  platform?: string;
  language?: string;
  response?: number;
  results?: (string | Error)[];
  pending?: boolean;
  restartError?: boolean;
} = {}) {
  const scripts: string[] = [];
  const dialogs: Electron.MessageBoxOptions[] = [];
  const errors: string[] = [];
  let restarts = 0;
  const process = {
    platform: options.platform ?? "win32",
    env: { SystemRoot: "C:\\Windows" },
  };
  const windows = loadSource<typeof import("../electron/utilities/windows-font-smoothing")>(
    new URL("../electron/utilities/windows-font-smoothing.ts", import.meta.url),
    {
      "node:path": { win32 },
      "node:util": { promisify: (fn: unknown) => fn },
      "node:child_process": {
        async execFile(file: string, args: string[], config: { timeout: number }) {
          expect(file).toBe("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
          expect(config.timeout).toBeGreaterThan(0);
          scripts.push(args.at(-1)!);
          const stdout = options.results?.[scripts.length - 1] ?? "0\r\n";
          if (stdout instanceof Error) throw stdout;
          return { stdout };
        },
      },
    },
    { process },
  );
  const startup = loadSource<typeof import("../electron/main/startup-font-smoothing")>(
    new URL("../electron/main/startup-font-smoothing.ts", import.meta.url),
    {
      electron: {
        dialog: {
          async showMessageBox(dialog: Electron.MessageBoxOptions) {
            dialogs.push(dialog);
            return { response: options.response ?? dialog.cancelId };
          },
        },
      },
      "../service/config-service": { ConfigService: { getKey: () => options.language ?? "id" } },
      "../service/logger-service": {
        LoggerService: { write: (_: unknown, context: string) => errors.push(context) },
      },
      "../utilities/windows-font-smoothing": windows,
      "../utilities/restart-application": {
        async restartApplication() {
          if (options.restartError) throw Error("restart failed");
          restarts++;
        },
      },
      "../../src/locales/en.json": en,
      "../../src/locales/id.json": id,
    },
    { process },
  );
  return {
    async run() {
      const restarting = await startup.offerFontSmoothing(() => !options.pending);
      return { restarting, restarts, dialogs, scripts, errors };
    },
  };
}

test.each(["darwin", "linux"])("no Windows check on %s", async (platform) => {
  const result = await fixture({ platform }).run();
  expect(result.scripts).toHaveLength(0);
  expect(result.dialogs).toHaveLength(0);
  expect(result.restarting).toBe(false);
});

test("an enabled setting is read without a prompt or write", async () => {
  const result = await fixture({ results: ["1\r\n"] }).run();
  expect(result.scripts).toHaveLength(1);
  expect(result.scripts[0]).toContain("::Read(0x004A");
  expect(result.scripts[0]).not.toContain("::Write(");
  expect(result.dialogs).toHaveLength(0);
  expect(result.errors).toHaveLength(0);
  expect(result.restarting).toBe(false);
});

test.each(["", "unknown", Error("PowerShell unavailable")])(
  "failed or ambiguous reads continue startup without offering a change (%s)",
  async (value) => {
    const result = await fixture({ results: [value] }).run();
    expect(result.dialogs).toHaveLength(0);
    expect(result.scripts).toHaveLength(1);
    expect(result.errors).toEqual(["startup:font-smoothing"]);
    expect(result.restarting).toBe(false);
  },
);

test("Later and Escape keep the existing Windows setting", async () => {
  const result = await fixture().run();
  expect(result.dialogs[0]).toMatchObject({
    message: id.startup_font_smoothing.title,
    defaultId: 1,
    cancelId: 1,
    buttons: [id.startup_font_smoothing.enable, "Nanti"],
  });
  expect(result.scripts).toHaveLength(1);
  expect(result.restarts).toBe(0);
});

test("explicit consent enables and checks the live value before restarting", async () => {
  const result = await fixture({ response: 0, language: "en", results: ["0", "1"] }).run();
  expect(result.dialogs[0].message).toBe(en.startup_font_smoothing.title);
  expect(result.scripts).toHaveLength(2);
  expect(result.scripts[1]).toContain("::Write(0x004B, 1, [IntPtr]::Zero, 3)");
  expect(result.scripts[1].indexOf("::Read(")).toBeGreaterThan(result.scripts[1].indexOf("::Write("));
  expect(result.restarting).toBe(true);
  expect(result.restarts).toBe(1);
});

test.each(["0", Error("denied")])("failed activation gives manual instructions (%s)", async (value) => {
  const result = await fixture({ response: 0, results: ["0", value] }).run();
  expect(result.dialogs[1].detail).toBe(id.startup_font_smoothing.manual);
  expect(result.errors).toEqual(["startup:font-smoothing:enable"]);
  expect(result.restarts).toBe(0);
  expect(result.restarting).toBe(false);
});

test.each([{ pending: true }, { restartError: true }])(
  "defer restart and continue startup when needed (%j)",
  async (options) => {
    const result = await fixture({ response: 0, results: ["0", "1"], ...options }).run();
    expect(result.dialogs[1].detail).toBe(id.startup_font_smoothing.restart);
    expect(result.restarting).toBe(false);
    expect(result.restarts).toBe(0);
  },
);

test("a second file received during the prompt is delivered once after startup", () => {
  const { FileOpenManager } = loadSource<typeof import("../electron/managers/file-open-manager")>(
    new URL("../electron/managers/file-open-manager.ts", import.meta.url),
    { "../service/deep-link-service": { DeepLinkService: { isDeepLink: () => undefined } } },
    { process: { argv: [] } },
  );
  const app = Object.assign(new EventEmitter(), { requestSingleInstanceLock: () => true });
  const files: string[] = [];
  const manager = new FileOpenManager((file) => files.push(file));
  manager.bootstrap(app as unknown as Electron.App);
  app.emit("second-instance", {}, ["second.hightex"]);
  expect(manager.hasPendingOpens).toBe(true);
  expect(files).toEqual([]);
  manager.flush();
  expect(manager.hasPendingOpens).toBe(false);
  app.emit("second-instance", {}, ["third.hightex"]);
  expect(files).toEqual(["second.hightex", "third.hightex"]);
});
