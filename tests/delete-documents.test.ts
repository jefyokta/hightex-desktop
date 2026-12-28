import { expect, test } from "bun:test";
import { loadSource } from "./helpers/load-source";

function fixture(confirmed: boolean) {
  const removed: string[] = [];
  const events: unknown[] = [];
  const errors: unknown[] = [];
  const documents = {
    deletionTargets: async (ids: string[]) =>
      ids.map((id) => ({ doc: { id, title: id }, ids: [id, id + "-version"] })),
    async remove(id: string, ids: string[]) {
      if (id === "blocked") throw Error("unavailable");
      removed.push(...ids);
    },
  };
  const { deleteDocuments } = loadSource<typeof import("../src/workspaces/delete-documents")>(
    new URL("../src/workspaces/delete-documents.ts", import.meta.url),
    {
      "@/editor/storage": { Storage: { instance: { documents } } },
      "@/editor/notifications": {
        editorNotifications: { dispatch: (...args: unknown[]) => events.push(args) },
      },
      "@/utils/lang": { t: (key: string) => key },
      "@/utils/confirm": { confirm: async () => confirmed },
      "@/utils/progressive-toast": {
        progressiveToast: () => ({
          update() {},
          success() {},
          error: (error: unknown) => errors.push(error),
        }),
      },
      "@/exception/interfaces/should-notified": { ShouldNotified: class {} },
    },
  );
  return { deleteDocuments, removed, events, errors };
}

test("cancelled document deletion leaves the draft and its versions in place", async () => {
  const f = fixture(false);
  expect(await f.deleteDocuments("draft")).toEqual([]);
  expect(f.removed).toEqual([]);
  expect(f.events).toEqual([]);
});

test("a partial deletion only announces the documents that were removed", async () => {
  const f = fixture(true);
  const ids = await f.deleteDocuments("draft", "blocked");
  expect(ids).toEqual(["draft", "draft-version"]);
  expect(f.removed).toEqual(["draft", "draft-version"]);
  expect(f.errors).toHaveLength(1);
  expect(f.events).toEqual([["documents:deleted", { documentIds: ["draft", "draft-version"] }]]);
});
