import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import {
  isWorkspaceSection, isReviewRoute,
  isApplicationRoute,
  workspaceRoute, workspaceSectionRoutes,
} from "../shared/application-navigation";

test("workspace navigation rejects non-editor senders and arbitrary targets before opening the main window", async () => {
  const handlers = new Map<string, (...args: unknown[]) => Promise<void>>();
  const opened: string[] = [];
  const editorWindow = {};
  const source = readFileSync(
    new URL("../electron/handlers/editor-handler.ts", import.meta.url),
    "utf8",
  );
  const exports: { EditorHandler?: { register(application: unknown): void } } =
    {};
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
    {
      exports,
      require(id: string) {
        if (id === "./writing-handler") return { registerWriting: () => {} };
        if (id === "@main/windows/editor-window")
          return {
            EditorWindow: {
              getFromWindow: (window: unknown) =>
                window === editorWindow ? { document: { id: "doc A&B" } } : undefined,
            },
          };
        if (id === "@main/utilities/ipc-main")
          return {
            IPCMain: {
              handle: (
                channel: string,
                callback: (...args: unknown[]) => Promise<void>,
              ) => handlers.set(channel, callback),
            },
          };
        if (id === "electron")
          return {
            BrowserWindow: {
              fromWebContents: (sender: unknown) =>
                sender === "editor-sender" ? editorWindow : undefined,
            },
          };
        if (id === "../workspaces/runtime")
          return { WorkspaceRuntime: { switching: false } };
        if (id === "../../shared/application-navigation")
          return { isWorkspaceSection, isReviewRoute };
        throw Error("Unexpected dependency: " + id);
      },
    },
  );
  exports.EditorHandler!.register({
    openWorkspaceSection: async (section: Parameters<typeof workspaceRoute>[0], id: string) => {
      opened.push(workspaceRoute(section, id));
    },
  });
  const navigate = handlers.get("editor:open-workspace-section")!;
  await expect(navigate({ sender: "other-sender" }, "cloud")).rejects.toThrow(
    "editor window",
  );
  await expect(
    navigate({ sender: "editor-sender" }, "https://untrusted.test/"),
  ).rejects.toThrow("Invalid workspace section");
  await expect(
    navigate({ sender: "editor-sender" }, { section: "cloud" }),
  ).rejects.toThrow("Invalid workspace section");
  expect(opened).toEqual([]);
  await navigate({ sender: "editor-sender" }, "cloud");
  await navigate({ sender: "editor-sender" }, "submissions");
  await navigate({ sender: "editor-sender" }, "categories");
  expect(opened).toEqual([
    "/dashboard/projects/cloud?localDocumentId=doc%20A%26B",
    "/dashboard/submissions?localDocumentId=doc%20A%26B",
    "/dashboard/categories",
  ]);
  expect(opened.every(isApplicationRoute)).toBeTrue();
  expect(isApplicationRoute(opened[0] + "&redirect=elsewhere")).toBeFalse();
  expect(isApplicationRoute("/dashboard/categories?localDocumentId=abc")).toBeFalse();
  expect(isApplicationRoute(workspaceSectionRoutes.categories)).toBeTrue();
  expect(isApplicationRoute(workspaceSectionRoutes.cloud)).toBeTrue();
  expect(isApplicationRoute(workspaceSectionRoutes.submissions)).toBeTrue();
  const review = "/dashboard/submissions/server-a/87?panel=revisions";
  expect(isApplicationRoute(review)).toBeTrue();
  await navigate({ sender: "editor-sender" }, review);
  expect(opened[3]).toBe(review);
  expect(isApplicationRoute(review + "&redirect=elsewhere")).toBeFalse();
  expect(isApplicationRoute("/profile")).toBeTrue();
  expect(isApplicationRoute("https://untrusted.test/")).toBeFalse();
});
