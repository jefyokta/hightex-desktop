import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import * as nodeFs from "node:fs";
import * as nodePath from "node:path";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as categoryDesktopVersion from "../src/document-engine/category/desktop-version";
import { describeError } from "../src/exception/error-description";
import * as shared from "../shared/hxc-cli";
import { categoryFixture, categoryFixtureFiles } from "./helpers/category-archive.cjs";
import { loadSource } from "./helpers/load-source";

function withTemp(run: (root: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), "hightex-hxc-router-"));
  return run(root).finally(() => rmSync(root, { recursive: true, force: true }));
}

function routerHarness() {
  const previews: shared.HxcPreviewRequest[] = [];
  const calls: {
    args: string[];
    window: unknown;
    options: unknown;
  }[] = [];
  let failure: Error | undefined;
  let window: { isDestroyed: () => boolean } | undefined = {
    isDestroyed: () => false,
  };

  class CLIService {
    constructor(
      private readonly args: string[],
      private readonly browserWindow: unknown,
      private readonly options: unknown,
    ) {}
    async handle() {
      calls.push({
        args: this.args,
        window: this.browserWindow,
        options: this.options,
      });
      if (failure) throw failure;
    }
  }

  const { CliRouter } = loadSource<
    typeof import("../electron/server/application-hosts/cli")
  >(
    new URL("../electron/server/application-hosts/cli.ts", import.meta.url),
    {
      "node:fs": nodeFs,
      "node:path": nodePath,
      "@main/main/application": {
        Application: {
          get instance() {
            return { window };
          },
        },
      },
      "../../service/hxc-preview": {
        startHxcPreview: (request: shared.HxcPreviewRequest) => previews.push(request),
      },
      "../../service/cli-service": {
        CLIService,
        writeCliResult: (path: string | undefined, result: unknown) => {
          if (path) writeFileSync(path, JSON.stringify(result));
        },
      },
      "../../../src/document-engine/category/desktop-version":
        categoryDesktopVersion,
      "../../../src/exception/error-description": { describeError },
      "../../../shared/hxc-cli": shared,
      "./contract": {
        Router: class {
          notFound() {
            return new Response("Not Found", { status: 404 });
          }
        },
      },
    },
    {
      Response,
      console: { error() {}, log() {} },
    },
  );

  return {
    router: new CliRouter(), previews,
    calls,
    setFailure(error: Error | undefined) {
      failure = error;
    },
    setWindow(value: typeof window) {
      window = value;
    },
  };
}

function requestFile(root: string, request: unknown) {
  const requestPath = join(root, `hightex-hxc-request-${randomUUID()}.json`);
  writeFileSync(requestPath, JSON.stringify(request));
  return {
    requestPath,
    url: new URL(shared.buildHxcCliRequestUrl(requestPath)),
  };
}

function resultPath(root: string, command: "compile" | "documents") {
  return join(
    root,
    `hightex-hxc-${command === "documents" ? "documents" : "result"}-${randomUUID()}.json`,
  );
}

function writeSource(root: string) {
  const directory = join(root, "source");
  const files = { ...categoryFixtureFiles(1, "1.0.0") };
  delete files["manifest.json"];
  for (const [path, bytes] of Object.entries(files)) {
    const absolute = join(directory, ...path.split("/"));
    mkdirSync(join(absolute, ".."), { recursive: true });
    writeFileSync(absolute, bytes);
  }
  return directory;
}

describe("hightex cli route", () => {
  test("consumes a documents request and maps it to CLIService", async () => {
    await withTemp(async (root) => {
      const harness = routerHarness();
      const result = resultPath(root, "documents");
      const { requestPath, url } = requestFile(root, {
        version: 1,
        command: "documents",
        resultPath: result,
      });
      const response = await harness.router.handle(url);
      expect(response.status).toBe(200);
      expect(existsSync(requestPath)).toBe(false);
      expect(harness.calls).toEqual([
        {
          args: ["documents", `--result=${result}`],
          window: { isDestroyed: expect.any(Function) },
          options: { setExitCode: false },
        },
      ]);
    });
  });

  test("maps a folder preview request and passes identity flags", async () => {
    await withTemp(async (root) => {
      const harness = routerHarness();
      const source = writeSource(root);
      const output = join(root, "preview.pdf");
      const result = resultPath(root, "compile");
      const { url } = requestFile(root, {
        version: 1,
        command: "compile",
        documentId: "doc-1",
        source,
        mode: "folder",
        categoryId: 7,
        resourceVersion: "1.2.3",
        minDesktopVersion: "1.12.0",
        output,
        resultPath: result,
      });
      expect((await harness.router.handle(url)).status).toBe(200);
      expect(harness.calls[0].args).toEqual([
        "compile",
        "doc-1",
        `--category-format=${source}`,
        `--out=${output}`,
        `--result=${result}`,
        "--category=7",
        "--version=1.2.3",
        "--min-desktop=1.12.0",
      ]);

      const archive = join(root, "category-1.hxc");
      writeFileSync(archive, categoryFixture(1, "1.0.0"));
      const archiveResult = resultPath(root, "compile");
      const archiveRequest = requestFile(root, {
        version: 1,
        command: "compile",
        documentId: "doc-1",
        source: archive,
        mode: "archive",
        output,
        resultPath: archiveResult,
      });
      expect((await harness.router.handle(archiveRequest.url)).status).toBe(200);
      expect(harness.calls[1].args).toEqual([
        "compile",
        "doc-1",
        `--category-format=${archive}`,
        `--out=${output}`,
        `--result=${archiveResult}`,
      ]);
    });
  });

  test("rejects malformed URLs, unsafe paths, and replayed requests", async () => {
    await withTemp(async (root) => {
      const harness = routerHarness();
      expect(
        (
          await harness.router.handle(
            new URL("hightex://cli/other/request"),
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await harness.router.handle(
            new URL("hightex://cli/request/abc?x=1"),
          )
        ).status,
      ).toBe(400);

      const validResult = resultPath(root, "documents");
      const { url, requestPath } = requestFile(root, {
        version: 1,
        command: "documents",
        resultPath: validResult,
      });
      expect((await harness.router.handle(url)).status).toBe(200);
      expect((await harness.router.handle(url)).status).toBe(404);
      expect(existsSync(requestPath)).toBe(false);

      const wrongName = join(root, "request.json");
      writeFileSync(
        wrongName,
        JSON.stringify({ version: 1, command: "documents", resultPath: validResult }),
      );
      expect(
        (
          await harness.router.handle(
            new URL(shared.buildHxcCliRequestUrl(wrongName)),
          )
        ).status,
      ).toBe(400);

      const outsideResult = join(root, "outside.json");
      const wrongResult = requestFile(root, {
        version: 1,
        command: "documents",
        resultPath: outsideResult,
      });
      expect((await harness.router.handle(wrongResult.url)).status).toBe(400);
      expect(existsSync(wrongResult.requestPath)).toBe(false);

      const source = writeSource(root);
      const insideOutput = requestFile(root, {
        version: 1,
        command: "compile",
        documentId: "doc-1",
        source,
        mode: "folder",
        categoryId: 1,
        resourceVersion: "0.0.0-dev",
        output: join(source, "preview.pdf"),
        resultPath: resultPath(root, "compile"),
      });
      expect((await harness.router.handle(insideOutput.url)).status).toBe(400);

      const invalidJson = {
        path: join(root, `hightex-hxc-request-${randomUUID()}.json`),
      };
      writeFileSync(invalidJson.path, "not json");
      expect(
        (
          await harness.router.handle(
            new URL(shared.buildHxcCliRequestUrl(invalidJson.path)),
          )
        ).status,
      ).toBe(400);
      expect(existsSync(invalidJson.path)).toBe(false);

      const linkTarget = join(root, "target.json");
      writeFileSync(
        linkTarget,
        JSON.stringify({
          version: 1,
          command: "documents",
          resultPath: resultPath(root, "documents"),
        }),
      );
      const link = join(root, `hightex-hxc-request-${randomUUID()}.json`);
      symlinkSync(linkTarget, link);
      expect(
        (
          await harness.router.handle(
            new URL(shared.buildHxcCliRequestUrl(link)),
          )
        ).status,
      ).toBe(400);
    });
  });

  test("writes structured failures when the Desktop window or service fails", async () => {
    await withTemp(async (root) => {
      const harness = routerHarness();
      harness.setWindow(undefined);
      const missingWindowResult = resultPath(root, "documents");
      const missingWindow = requestFile(root, {
        version: 1,
        command: "documents",
        resultPath: missingWindowResult,
      });
      expect((await harness.router.handle(missingWindow.url)).status).toBe(503);
      expect(JSON.parse(readFileSync(missingWindowResult, "utf8"))).toMatchObject({
        ok: false,
        error: { message: expect.stringContaining("window") },
      });

      harness.setWindow({ isDestroyed: () => false });
      harness.setFailure(new Error("renderer closed"));
      const failedResult = resultPath(root, "compile");
      const failed = requestFile(root, {
        version: 1,
        command: "compile",
        documentId: "doc-1",
        source: join(root, "missing.hxc"),
        mode: "archive",
        output: join(root, "preview.pdf"),
        resultPath: failedResult,
      });
      expect((await harness.router.handle(failed.url)).status).toBe(500);
      expect(JSON.parse(readFileSync(failedResult, "utf8"))).toEqual({
        ok: false,
        documentId: "doc-1",
        error: { message: "renderer closed" },
      });
    });
  });

  test("shared URL helpers round-trip absolute paths and enforce request names", () => {
    const requestPath = join(tmpdir(), `hightex-hxc-request-${randomUUID()}.json`);
    expect(shared.cliRequestPathFromUrl(shared.buildHxcCliRequestUrl(requestPath))).toBe(
      requestPath,
    );
    expect(shared.isHxcCliRequestPath(requestPath)).toBe(true);
    expect(shared.isHxcCliRequestPath(join(tmpdir(), "other.json"))).toBe(false);
    expect(shared.isHxcCliResultPath(resolve("/tmp/hightex-hxc-result-x.json"), "compile")).toBe(
      false,
    );
  });
});

test("routes HTML requests separately without allowing PDF output or archive overrides", async () => {
  await withTemp(async root => {
    const harness = routerHarness();
    const request: shared.HxcPreviewRequest = {
      version: 1, command: "preview", documentId: "demo", mode: "archive",
      source: join(root, "source.hxc"), resultPath: resultPath(root, "compile"), watermark: true,
    };
    for (const extra of [{ output: join(root, "file.pdf") }, { categoryId: 1 }]) {
      const invalid = requestFile(root, { ...request, ...extra });
      expect((await harness.router.handle(invalid.url)).status).toBe(400);
    }
    expect((await harness.router.handle(requestFile(root, request).url)).status).toBe(200);
    expect(harness.previews).toEqual([request]);
    expect(harness.calls).toHaveLength(0);
  });
});
