import { expect, test } from "bun:test";
import { loadSource } from "./helpers/load-source";
import { ExternalReferenceInbox } from "../electron/service/external-reference-inbox";
import {
  parseExternalReferenceLink,
  externalReferenceLink,
  validateExternalReference,
} from "../shared/external-reference";

test("raw BibTeX delivery uses the versioned contract without rewriting source bytes", () => {
  const input = {
    format: "bibtex" as const,
    bibtex: "@article{a,title={日本語},author={Doe, Jane},year={2026}}",
  };
  expect(parseExternalReferenceLink(externalReferenceLink(input))).toEqual(
    input,
  );
  expect(() =>
    externalReferenceLink({ format: "bibtex", bibtex: " " }),
  ).toThrow("bibtex");
});

test("external reference IPC only permits the active main window and main frame", async () => {
  const handlers = new Map<
    string,
    (event: Electron.IpcMainInvokeEvent, id?: unknown) => unknown
  >();
  const runtime = {
    profile: { id: "first" },
    migrating: false,
    switching: false,
  };
  const frame = {};
  const sender = { mainFrame: frame, send: () => {} };
  let stored: Parameters<ExternalReferenceInbox["enqueue"]>[1] | undefined;
  const requests: import("../shared/external-reference").ExternalReferenceRequest[] =
    [];
  const inbox = new ExternalReferenceInbox({
    get: () => requests,
    set: (next) => {
      requests.splice(0, requests.length, ...next);
    },
  });
  const application = {
    window: { webContents: sender },
    externalReferences: inbox,
  };
  const { registerExternalReferenceHandlers } = loadSource<
    typeof import("../electron/handlers/external-reference-handler")
  >(
    new URL(
      "../electron/handlers/external-reference-handler.ts",
      import.meta.url,
    ),
    {
      "../utilities/ipc-main": {
        IPCMain: {
          handle: (
            name: string,
            handler: typeof handlers extends Map<string, infer H> ? H : never,
          ) => handlers.set(name, handler),
        },
      },
      "../workspaces/runtime": { WorkspaceRuntime: runtime },
    },
  );
  registerExternalReferenceHandlers(
    application as unknown as Parameters<
      typeof registerExternalReferenceHandlers
    >[0],
  );
  stored = validateExternalReference({
    title: "Source",
    url: "https://example.org",
  });
  const pending = inbox.enqueue("first", stored);
  const event = {
    sender,
    senderFrame: frame,
  } as unknown as Electron.IpcMainInvokeEvent;
  expect(handlers.get("external-references:pending")!(event)).toEqual(pending);
  expect(() =>
    handlers.get("external-references:pending")!({
      ...event,
      sender: {},
    } as Electron.IpcMainInvokeEvent),
  ).toThrow("main HighTex window");
  expect(() =>
    handlers.get("external-references:pending")!({
      ...event,
      senderFrame: {},
    } as Electron.IpcMainInvokeEvent),
  ).toThrow("main HighTex window");
  runtime.switching = true;
  expect(() =>
    handlers.get("external-references:dismiss")!(event, pending.id),
  ).toThrow("workspace unavailable");
  runtime.switching = false;
  runtime.migrating = true;
  expect(() => handlers.get("external-references:pending")!(event)).toThrow(
    "workspace unavailable",
  );
  runtime.migrating = false;
  handlers.get("external-references:dismiss")!(event, pending.id);
  expect(inbox.pending("first")).toBeNull();
});
