import { expect, test } from "bun:test";
import { loadSource } from "./helpers/load-source";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("committed undo rechecks status after a stale read without hashing every edit", async () => {
  const status = (modified: boolean) => ({
    modified,
    missing: false,
    path: "/fixture.hightex",
  });
  let changed!: () => void,
    initial = false,
    reads = 0;
  const pending: ReturnType<typeof deferred<ReturnType<typeof status>>>[] = [];
  const { DocumentSaving } = loadSource<
    typeof import("../src/editor/document/files/saving")
  >(new URL("../src/editor/document/files/saving.ts", import.meta.url), {
    "@/hooks/use-ipc": {},
    "../../manager": { Manager: { app: { on: () => () => {} } } },
    "../../document-drafts": { documentDrafts: { has: () => false } },
    "../../storage/document-source-observer": {
      observeDocumentSources: (_ids: string[], callback: () => void) => {
        changed = callback;
        return { ready: Promise.resolve() };
      },
    },
    "./source": {
      documentFiles: {
        status: async () => {
          if (++reads <= 2) return status(false);
          const result = deferred<ReturnType<typeof status>>();
          pending.push(result);
          return result.promise;
        },
      },
    },
    sonner: {
      toast: {
        error: () => {
          throw Error("Unexpected failure");
        },
      },
    },
    "@/utils/lang": { t: (key: string) => key },
  });
  const saving = new DocumentSaving();
  await saving.start("doc", new Uint8Array());
  const unwatch = saving.watchChapter({
    snapshot: () => ({ id: "doc.2", content: [] }),
    isInitial: () => initial,
    flush: async () => {},
  });
  saving.changed();
  changed();
  changed();
  expect(reads).toBe(2);
  expect(saving.read().modified).toBe(true);
  initial = true;
  changed();
  changed();
  expect(reads).toBe(4);
  pending[0].resolve(status(false));
  await Promise.resolve();
  await Promise.resolve();
  expect(saving.read().modified).toBe(true);
  pending[1].resolve(status(false));
  await Promise.resolve();
  await Promise.resolve();
  expect(saving.read().modified).toBe(false);
  // Another field can remain modified even when the current chapter was undone.
  changed();
  pending[2].resolve(status(true));
  await Promise.resolve();
  await Promise.resolve();
  expect(saving.read().modified).toBe(true);
  unwatch();
  saving.stop();
});
