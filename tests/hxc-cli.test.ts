import { describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  documentsRequest,
  previewCompileRequest,
  runHxcCli,
  type HxcAppInvocation,
} from "../tooling/hxc";
import { cliRequestPathFromUrl, type HxcCliRequest } from "../shared/hxc-cli";
import { categoryFixture, categoryFixtureFiles } from "./helpers/category-archive.cjs";

function withTemp(run: (root: string) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), "hightex-hxc-cli-"));
  return run(root).finally(() => rmSync(root, { recursive: true, force: true }));
}

function writeSource(
  root: string,
  options: { manifest?: boolean; categoryId?: number; resourceVersion?: string } = {},
) {
  const directory = join(root, "source");
  const files = { ...categoryFixtureFiles(options.categoryId ?? 1, options.resourceVersion ?? "1.0.0") };
  if (!options.manifest) delete files["manifest.json"];
  for (const [path, bytes] of Object.entries(files)) {
    const absolute = join(directory, ...path.split("/"));
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, bytes);
  }
  return directory;
}

function io() {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    deps: {
      stdout: (line: string) => stdout.push(line),
      stderr: (line: string) => stderr.push(line),
    },
  };
}

function manualWatcher() {
  let listener: (() => void) | undefined;
  let stopped = false;
  let watched = 0;
  return {
    watch: (_source: string, onChange: () => void) => {
      watched++;
      listener = onChange;
      return () => {
        stopped = true;
      };
    },
    trigger() {
      listener?.();
    },
    get stopped() {
      return stopped;
    },
    get watched() {
      return watched;
    },
  };
}

async function waitFor<T>(check: () => T, label: string, timeoutMs = 2000): Promise<NonNullable<T>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = check();
    if (value) return value as NonNullable<T>;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const successResult = (invocation: HxcAppInvocation): CategoryCompileResult => ({
  ok: true,
  documentId: invocation.documentId,
  output: invocation.output,
  categoryId: invocation.categoryId ?? 1,
  resourceVersion: invocation.resourceVersion ?? "1.0.0",
  digest: "a".repeat(64),
});

describe("hxc validate", () => {
  test("validates a source folder and prints JSON", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const code = await runHxcCli(
        ["validate", source, "--category=7", "--version=2.0.0", "--json"],
        capture.deps,
      );
      expect(code).toBe(0);
      expect(capture.stderr).toEqual([]);
      const payload = JSON.parse(capture.stdout[0]);
      expect(payload).toMatchObject({
        ok: true,
        command: "validate",
        categoryId: 7,
        resourceVersion: "2.0.0",
      });
      expect(payload.digest).toMatch(/^[a-f0-9]{64}$/);
      expect(payload.bytes).toBeGreaterThan(0);
    });
  });

  test("uses the dev version default and validates folders with manifest and archives", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      expect(await runHxcCli(["validate", source, "--category=4"], capture.deps)).toBe(0);
      expect(capture.stdout[0]).toContain("OK category 4@0.0.0-dev sha256:");

      const withManifest = writeSource(join(root, "manifest"), {
        manifest: true,
        categoryId: 2,
        resourceVersion: "2.0.0",
      });
      capture.stdout.length = 0;
      expect(await runHxcCli(["validate", withManifest], capture.deps)).toBe(0);
      expect(capture.stdout[0]).toContain("OK category 2@2.0.0 sha256:");

      const archivePath = join(root, "category-1.hxc");
      writeFileSync(archivePath, categoryFixture(1, "1.0.0"));
      capture.stdout.length = 0;
      expect(await runHxcCli(["validate", archivePath], capture.deps)).toBe(0);
      expect(capture.stdout[0]).toContain("OK category 1@1.0.0 sha256:");
    });
  });

  test("returns structured JSON failures and cause chains", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      rmSync(join(source, "print.css"));
      const capture = io();
      expect(
        await runHxcCli(["validate", source, "--category=1", "--json"], capture.deps),
      ).toBe(1);
      const payload = JSON.parse(capture.stdout[0]);
      expect(payload.ok).toBe(false);
      expect(payload.command).toBe("validate");
      expect(payload.error.message).toContain("print.css");

      capture.stdout.length = 0;
      const missing = join(root, "missing.hxc");
      expect(await runHxcCli(["validate", missing], capture.deps)).toBe(1);
      expect(capture.stderr.join("\n")).toContain("path cannot be read");
      expect(capture.stderr.some((line) => line.startsWith("  caused by:"))).toBe(true);
    });
  });

  test("rejects bad flags and missing paths with usage or validation codes", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const archivePath = join(root, "category-1.hxc");
      writeFileSync(archivePath, categoryFixture(1, "1.0.0"));
      const withManifest = writeSource(join(root, "manifest"), { manifest: true });
      const capture = io();
      const cases: string[][] = [
        ["nope"],
        ["validate"],
        ["validate", source],
        ["validate", source, "--category=0"],
        ["validate", source, "--category=abc"],
        ["validate", source, "--category"],
        ["validate", source, "--category=1", "--min-desktop=1.x"],
        ["validate", source, "--category=1", "--bogus=1"],
        ["validate", source, "--category=1", "--json=1"],
        ["validate", archivePath, "--category=1"],
        ["validate", withManifest, "--category=2"],
      ];
      for (const argv of cases) {
        capture.stderr.length = 0;
        expect(await runHxcCli(argv, capture.deps)).toBe(2);
        expect(capture.stderr.length).toBeGreaterThan(0);
      }
      capture.stdout.length = 0;
      expect(await runHxcCli([], capture.deps)).toBe(0);
      expect(capture.stdout.join("\n")).toContain("Usage:");
      capture.stdout.length = 0;
      expect(await runHxcCli(["--help"], capture.deps)).toBe(0);
      expect(capture.stdout.join("\n")).toContain("Usage:");
      capture.stdout.length = 0;
      expect(await runHxcCli(["validate", "--help"], capture.deps)).toBe(0);
      expect(capture.stdout.join("\n")).toContain("Usage:");
    });
  });
});

describe("hxc dev", () => {
  test("renders on start, uses the default temp output, and opens once", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const watcher = manualWatcher();
      const invocations: HxcAppInvocation[] = [];
      const opened: string[] = [];
      const controller = new AbortController();
      const tempDir = join(root, "temp");
      const running = runHxcCli(
        [
          "dev",
          source,
          "--document=doc-1",
          "--category=9",
          "--version=1.2.3",
          "--open",
        ],
        {
          ...capture.deps,
          tempDir,
          debounceMs: 0,
          watchSource: watcher.watch,
          signal: controller.signal,
          openFile: (path) => opened.push(path),
          invokeApp: async (invocation) => {
            invocations.push(invocation);
            writeFileSync(invocation.output, `pdf-${invocations.length}`);
            return successResult(invocation);
          },
        },
      );
      await waitFor(() => invocations.length === 1, "initial render");
      const invocation = invocations[0];
      const expectedOutput = join(tempDir, "hightex-hxc-preview", "9-doc-1.pdf");
      expect(invocation).toMatchObject({
        documentId: "doc-1",
        source,
        mode: "folder",
        categoryId: 9,
        resourceVersion: "1.2.3",
        output: expectedOutput,
      });
      expect(capture.stdout).toContain(`Watching ${source}`);
      await waitFor(() => capture.stdout.includes(`Saved ${expectedOutput}`), "Saved line");
      expect(opened).toEqual([expectedOutput]);

      watcher.trigger();
      await waitFor(() => invocations.length === 2, "second render");
      expect(opened).toEqual([expectedOutput]);

      controller.abort();
      expect(await running).toBe(0);
      expect(watcher.stopped).toBe(true);
    });
  });

  test("keeps the last PDF when a change becomes invalid, then recovers", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const watcher = manualWatcher();
      const invocations: HxcAppInvocation[] = [];
      const opened: string[] = [];
      const controller = new AbortController();
      const output = join(root, "out", "preview.pdf");
      const running = runHxcCli(
        [
          "dev",
          source,
          "--document=doc-1",
          "--category=1",
          "--out=" + output,
          "--open",
        ],
        {
          ...capture.deps,
          debounceMs: 0,
          watchSource: watcher.watch,
          signal: controller.signal,
          openFile: (path) => opened.push(path),
          invokeApp: async (invocation) => {
            invocations.push(invocation);
            writeFileSync(invocation.output, `pdf-${invocations.length}`);
            return successResult(invocation);
          },
        },
      );
      await waitFor(() => invocations.length === 1, "initial render");
      expect(opened).toEqual([output]);

      rmSync(join(source, "print.css"));
      watcher.trigger();
      await waitFor(
        () => capture.stderr.some((line) => line.includes("print.css")),
        "validation error",
      );
      expect(invocations).toHaveLength(1);

      writeFileSync(join(source, "print.css"), "section { color: black; }");
      watcher.trigger();
      await waitFor(() => invocations.length === 2, "recovered render");
      expect(opened).toEqual([output]);

      controller.abort();
      expect(await running).toBe(0);
    });
  });

  test("starts watching even when the initial source is invalid", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      rmSync(join(source, "print.css"));
      const capture = io();
      const watcher = manualWatcher();
      const invocations: HxcAppInvocation[] = [];
      const controller = new AbortController();
      const running = runHxcCli(
        ["dev", source, "--document=doc-1", "--category=1", `--out=${join(root, "preview.pdf")}`],
        {
          ...capture.deps,
          debounceMs: 0,
          watchSource: watcher.watch,
          signal: controller.signal,
          invokeApp: async (invocation) => {
            invocations.push(invocation);
            writeFileSync(invocation.output, "pdf");
            return successResult(invocation);
          },
        },
      );
      await waitFor(
        () => capture.stderr.some((line) => line.includes("print.css")),
        "initial validation error",
      );
      expect(invocations).toHaveLength(0);

      writeFileSync(join(source, "print.css"), "section { color: black; }");
      watcher.trigger();
      await waitFor(() => invocations.length === 1, "render after fix");
      controller.abort();
      expect(await running).toBe(0);
    });
  });

  test("serializes renders and coalesces changes to the latest one", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const watcher = manualWatcher();
      const invocations: HxcAppInvocation[] = [];
      const controller = new AbortController();
      let releaseFirst: (() => void) | undefined;
      const running = runHxcCli(
        ["dev", source, "--document=doc-1", "--category=1", `--out=${join(root, "preview.pdf")}`],
        {
          ...capture.deps,
          debounceMs: 0,
          watchSource: watcher.watch,
          signal: controller.signal,
          invokeApp: async (invocation) => {
            invocations.push(invocation);
            if (invocations.length === 1)
              await new Promise<void>((resolve) => {
                releaseFirst = resolve;
              });
            writeFileSync(invocation.output, `pdf-${invocations.length}`);
            return successResult(invocation);
          },
        },
      );
      await waitFor(() => invocations.length === 1 && releaseFirst !== undefined, "first render");
      watcher.trigger();
      await new Promise((resolve) => setTimeout(resolve, 10));
      watcher.trigger();
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(invocations).toHaveLength(1);

      releaseFirst!();
      await waitFor(() => invocations.length === 2, "second render");
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(invocations).toHaveLength(2);
      controller.abort();
      expect(await running).toBe(0);
    });
  });

  test("prints compile failures without stopping the watcher", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const watcher = manualWatcher();
      const invocations: HxcAppInvocation[] = [];
      const controller = new AbortController();
      const running = runHxcCli(
        ["dev", source, "--document=doc-1", "--category=1", `--out=${join(root, "preview.pdf")}`],
        {
          ...capture.deps,
          debounceMs: 0,
          watchSource: watcher.watch,
          signal: controller.signal,
          invokeApp: async (invocation) => {
            invocations.push(invocation);
            return {
              ok: false,
              documentId: invocation.documentId,
              error: { message: "render failed", causes: ["inner cause"] },
            };
          },
        },
      );
      await waitFor(() => capture.stderr.includes("render failed"), "render failure");
      expect(capture.stderr).toContain("  caused by: inner cause");

      watcher.trigger();
      await waitFor(() => invocations.length === 2, "retry after failure");
      controller.abort();
      expect(await running).toBe(0);
    });
  });

  test("validates usage, output location, and flags", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const watcher = manualWatcher();
      const controller = new AbortController();
      const options = {
        ...capture.deps,
        debounceMs: 0,
        watchSource: watcher.watch,
        signal: controller.signal,
        invokeApp: async () => {
          throw new Error("should not render");
        },
      };
      expect(
        await runHxcCli(["dev", source, `--out=${join(root, "out.pdf")}`], options),
      ).toBe(2);
      expect(
        await runHxcCli(["dev", source, "--document=doc-1"], options),
      ).toBe(2);
      expect(
        await runHxcCli(
          ["dev", source, "--document=doc-1", "--category=1", `--out=${join(source, "out.pdf")}`],
          options,
        ),
      ).toBe(2);
      expect(
        await runHxcCli(
          [
            "dev",
            source,
            "--document=doc-1",
            "--category=1",
            "--executable=/custom/HighTex",
            `--out=${join(root, "out.pdf")}`,
          ],
          options,
        ),
      ).toBe(2);
      expect(watcher.watched).toBe(0);
      expect(capture.stderr.join("\n")).toContain("outside the source folder");

      const archivePath = join(root, "category-1.hxc");
      writeFileSync(archivePath, categoryFixture(1, "1.0.0"));
      expect(
        await runHxcCli(
          ["dev", archivePath, "--document=doc-1", "--category=1", `--out=${join(root, "a.pdf")}`],
          options,
        ),
      ).toBe(2);
    });
  });

  test("builds URL compile requests without identity flags for archives", () => {
    const base = {
      documentId: "doc-1",
      source: "/src",
      output: "/out/preview.pdf",
    };
    expect(
      previewCompileRequest(
        {
          ...base,
          mode: "folder",
          categoryId: 3,
          resourceVersion: "1.0.0",
          minDesktopVersion: "1.2.0",
        },
        "/tmp/result.json",
      ),
    ).toEqual({
      version: 1,
      command: "compile",
      documentId: "doc-1",
      source: "/src",
      output: "/out/preview.pdf",
      resultPath: "/tmp/result.json",
      mode: "folder",
      categoryId: 3,
      resourceVersion: "1.0.0",
      minDesktopVersion: "1.2.0",
    });
    expect(
      previewCompileRequest(
        {
          ...base,
          source: "/src/category.hxc",
          output: "/out/preview.pdf",
          mode: "archive",
          categoryId: 3,
          resourceVersion: "1.0.0",
        },
        "/tmp/result.json",
      ),
    ).toEqual({
      version: 1,
      command: "compile",
      documentId: "doc-1",
      source: "/src/category.hxc",
      output: "/out/preview.pdf",
      resultPath: "/tmp/result.json",
      mode: "archive",
    });
    expect(documentsRequest("/tmp/result.json")).toEqual({
      version: 1,
      command: "documents",
      resultPath: "/tmp/result.json",
    });
  });

  test("hands preview requests to Desktop through a hightex URL", async () => {
    await withTemp(async (root) => {
      const source = writeSource(root);
      const capture = io();
      const watcher = manualWatcher();
      const controller = new AbortController();
      const tempDir = join(root, "temp");
      mkdirSync(tempDir, { recursive: true });
      const output = join(root, "preview.pdf");
      const seen: { request: HxcCliRequest; requestPath: string; url: string }[] = [];
      const running = runHxcCli(
        ["dev", source, "--document=doc-1", "--category=9", "--version=1.2.3", `--out=${output}`],
        {
          ...capture.deps,
          tempDir,
          debounceMs: 0,
          watchSource: watcher.watch,
          signal: controller.signal,
          openUrl: async (url) => {
            const requestPath = cliRequestPathFromUrl(url);
            expect(requestPath).toBeDefined();
            const request = JSON.parse(readFileSync(requestPath!, "utf8")) as HxcCliRequest;
            expect(existsSync(requestPath!)).toBe(true);
            unlinkSync(requestPath!);
            seen.push({ request, requestPath: requestPath!, url });
            const result: CategoryCompileResult = {
              ok: true,
              documentId: "doc-1",
              output,
              categoryId: 9,
              resourceVersion: "1.2.3",
              digest: "a".repeat(64),
            };
            writeFileSync(request.resultPath, JSON.stringify(result));
          },
        },
      );
      await waitFor(() => capture.stdout.includes(`Saved ${output}`), "URL preview result");
      expect(seen).toHaveLength(1);
      expect(seen[0].url).toStartWith("hightex://cli/request/");
      expect(seen[0].request).toMatchObject({
        version: 1,
        command: "compile",
        documentId: "doc-1",
        source,
        output,
        mode: "folder",
        categoryId: 9,
        resourceVersion: "1.2.3",
      });
      expect(seen[0].request.resultPath.startsWith(tempDir)).toBe(true);
      expect(existsSync(seen[0].requestPath)).toBe(false);
      expect(existsSync(seen[0].request.resultPath)).toBe(false);
      controller.abort();
      expect(await running).toBe(0);
    });
  });
});

describe("hxc documents", () => {
  test("lists Desktop workspace documents as JSON", async () => {
    const capture = io();
    let calls = 0;
    const code = await runHxcCli(["documents", "--json"], {
      ...capture.deps,
      queryAppDocuments: async () => {
        calls++;
        return {
          ok: true,
          documents: [
            { id: "doc-1", title: "Thesis", updatedAt: "2026-12-01T00:00:00.000Z" },
            { id: "doc-2", title: "", updatedAt: "2026-12-02T00:00:00.000Z" },
            { id: "   ", title: "Ignored" },
          ],
        };
      },
    });
    expect(code).toBe(0);
    expect(calls).toBe(1);
    expect(capture.stderr).toEqual([]);
    expect(JSON.parse(capture.stdout[0])).toEqual({
      ok: true,
      command: "documents",
      documents: [
        { id: "doc-1", title: "Thesis", updatedAt: "2026-12-01T00:00:00.000Z" },
        { id: "doc-2", title: "", updatedAt: "2026-12-02T00:00:00.000Z" },
      ],
    });
  });

  test("prints a human-readable list and empty state", async () => {
    const capture = io();
    expect(
      await runHxcCli(["documents"], {
        ...capture.deps,
        queryAppDocuments: async () => ({
          ok: true,
          documents: [
            { id: "doc-1", title: "Thesis" },
            { id: "doc-2", title: "" },
          ],
        }),
      }),
    ).toBe(0);
    expect(capture.stdout).toEqual(["doc-1\tThesis", "doc-2\tUntitled"]);

    capture.stdout.length = 0;
    expect(
      await runHxcCli(["documents"], {
        ...capture.deps,
        queryAppDocuments: async () => ({ ok: true, documents: [] }),
      }),
    ).toBe(0);
    expect(capture.stdout).toEqual(["No documents available."]);
  });

  test("reports Desktop failures in JSON and plain output", async () => {
    const capture = io();
    const failure = {
      ok: false,
      error: { message: "Cannot read workspace", causes: ["renderer unavailable"] },
    };
    expect(
      await runHxcCli(["documents", "--json"], {
        ...capture.deps,
        queryAppDocuments: async () => failure,
      }),
    ).toBe(1);
    expect(JSON.parse(capture.stdout[0])).toEqual({
      ok: false,
      command: "documents",
      error: failure.error,
    });

    capture.stdout.length = 0;
    capture.stderr.length = 0;
    expect(
      await runHxcCli(["documents"], {
        ...capture.deps,
        queryAppDocuments: async () => failure,
      }),
    ).toBe(1);
    expect(capture.stderr).toEqual([
      "Cannot read workspace",
      "  caused by: renderer unavailable",
    ]);
  });

  test("reads documents through a hightex URL and cleans up handoff files", async () => {
    await withTemp(async (root) => {
      const capture = io();
      const tempDir = join(root, "temp");
      mkdirSync(tempDir, { recursive: true });
      let request: HxcCliRequest | undefined;
      let requestPath: string | undefined;
      const code = await runHxcCli(["documents", "--json"], {
        ...capture.deps,
        tempDir,
        resultTimeoutMs: 1000,
        openUrl: (url) => {
          requestPath = cliRequestPathFromUrl(url);
          expect(requestPath).toBeDefined();
          request = JSON.parse(readFileSync(requestPath!, "utf8")) as HxcCliRequest;
          unlinkSync(requestPath!);
          writeFileSync(
            request.resultPath,
            JSON.stringify({
              ok: true,
              documents: [{ id: "doc-1", title: "Thesis" }],
            }),
          );
        },
      });
      expect(code).toBe(0);
      expect(request).toMatchObject({ version: 1, command: "documents" });
      expect(JSON.parse(capture.stdout[0])).toEqual({
        ok: true,
        command: "documents",
        documents: [{ id: "doc-1", title: "Thesis" }],
      });
      expect(existsSync(requestPath!)).toBe(false);
      expect(existsSync(request!.resultPath)).toBe(false);
    });
  });

  test("times out with a Desktop URL hint and removes the request", async () => {
    await withTemp(async (root) => {
      const capture = io();
      const tempDir = join(root, "temp");
      mkdirSync(tempDir, { recursive: true });
      let requestPath: string | undefined;
      const code = await runHxcCli(["documents", "--json"], {
        ...capture.deps,
        tempDir,
        resultTimeoutMs: 80,
        openUrl: (url) => {
          requestPath = cliRequestPathFromUrl(url);
        },
      });
      expect(code).toBe(1);
      expect(JSON.parse(capture.stdout[0]).error.message).toContain("hightex://");
      expect(requestPath).toBeDefined();
      expect(existsSync(requestPath!)).toBe(false);
    });
  });

  test("validates usage and rejects the removed executable flag", async () => {
    const capture = io();
    expect(await runHxcCli(["documents", "extra"], capture.deps)).toBe(2);
    expect(await runHxcCli(["documents", "--category=1"], capture.deps)).toBe(2);
    expect(await runHxcCli(["documents", "--executable=/app/HighTex"], capture.deps)).toBe(2);
    capture.stdout.length = 0;
    expect(await runHxcCli(["documents", "--help"], capture.deps)).toBe(0);
    expect(capture.stdout.join("\n")).toContain("bun run hxc:documents");
  });
});

describe("live HTML dev", () => {
  test("reuses Desktop, skips stale frames and keeps the last HTML after a bad save", async () => {
    await withTemp(async root => {
      const source = writeSource(root, { manifest: true });
      const output = join(root, "preview.html");
      const capture = io(), watcher = manualWatcher(), controller = new AbortController();
      const requests: HxcCliRequest[] = [];
      let channel = "";
      const running = runHxcCli(["dev", source, "--document=doc-1", "--preview=html",
        "--watermark", "--out=" + output], {
        ...capture.deps, tempDir:root, debounceMs:0, signal:controller.signal, watchSource:watcher.watch,
        openUrl(url) {
          const request = JSON.parse(readFileSync(cliRequestPathFromUrl(url)!, "utf8"));
          requests.push(request);
          channel = dirname(request.resultPath);
          writeFileSync(request.resultPath, JSON.stringify({ok:true}));
        },
      });
      try {
        await waitFor(()=>channel, "session");
        expect(requests[0]).toMatchObject({command:"preview",mode:"folder-manifest",watermark:true});
        expect(requests[0]).not.toHaveProperty("output");
        const frame = {documentId:"doc-1",revision:1,partial:false,html:"</script><script>bad()</script>"};
        const send = (name:string, data:object) => writeFileSync(join(channel, name+".json"), JSON.stringify(data));
        const revision = () => JSON.parse(readFileSync(join(channel,"state.json"),"utf8")).revision;
        send("document",frame);
        await waitFor(()=>existsSync(output),"first HTML");
        const first=readFileSync(output,"utf8");
        expect(first).toContain("Generate PDF");
        expect(first).not.toContain(frame.html);
        watcher.trigger();
        await waitFor(()=>revision()===2,"second revision");
        send("document",{...frame,html:"stale"});
        send("error",{revision:2,error:{message:"Invalid template"}});
        await waitFor(()=>capture.stderr.includes("Invalid template"),"error");
        expect(readFileSync(output,"utf8")).toBe(first);
        watcher.trigger();
        await waitFor(()=>revision()===3,"third revision");
        send("document",{...frame,revision:3,html:"fixed-template"});
        await waitFor(()=>readFileSync(output,"utf8").includes("fixed-template"),"recovery");
        expect(requests).toHaveLength(1);
      } finally {
        controller.abort();
        expect(await running).toBe(0);
      }
      expect(watcher.stopped).toBe(true);
      expect(existsSync(channel)).toBe(false);
    });
  });
  test("rejects unsupported modes and outputs before contacting Desktop", async () => {
    await withTemp(async root => {
      const source = writeSource(root);
      for (const args of [["--preview=bad"], ["--preview=html","--out="+join(source,"preview.html")],
        ["--preview=html","--out="+join(root,"preview.pdf")], ["--preview=html","--json"]]) {
        expect(await runHxcCli(["dev",source,"--category=1","--document=doc-1",...args],io().deps)).toBe(2);
      }
    });
  });
});

describe("HXC Web maintenance", () => {
  const env = { HIGHTEX_HXC_SERVER: "https://example.test", HIGHTEX_HXC_TOKEN: "test-only" };
  const digest = "a".repeat(64);

  test("uploads an older archive with updated versions and keeps the local source unchanged", async () => {
    await withTemp(async root => {
      const file = join(root, "test.hxc");
      const bytes = categoryFixture(7, "1.0.0");
      writeFileSync(file, bytes);
      const capture = io();
      let upload: RequestInit | undefined;
      const fetcher = async (url: string, init: RequestInit) => {
        expect(url).toBe(env.HIGHTEX_HXC_SERVER + "/api/v2/category-formats/7/draft");
        upload = init;
        return Response.json({ categoryId: 7, revision: 4, minDesktopVersion: "1.12.0" });
      };
      const code = await runHxcCli(["upload", file, "--version=1.0.1", "--min-desktop=1.12.0", "--revision=3"],
        { ...capture.deps, env, fetcher });
      expect(code).toBe(0);
      expect(upload?.redirect).toBe("error");
      expect(new Headers(upload?.headers).get("Authorization")).toBe("Bearer test-only");
      const form = upload?.body as FormData;
      expect(form.get("revision")).toBe("3");
      const archive = await (form.get("archive") as Blob).arrayBuffer();
      const { CategoryArchive } = await import("../src/document-engine/category/archive");
      expect((await CategoryArchive.read(new Uint8Array(archive))).manifest).toMatchObject({
        categoryId: 7, resourceVersion: "1.0.1", minDesktopVersion: "1.12.0",
      });
      expect(readFileSync(file).equals(bytes)).toBe(true);
      expect(capture.stdout.at(-1)).toContain("hxc:review --category=7 --revision=4");
    });
  });

  test("checks server review bytes, saves once and prints the explicit latest-only command", async () => {
    await withTemp(async root => {
      const file = join(root, "review.hxc");
      const bytes = categoryFixture(7, "1.0.1");
      const sha = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
      const capture = io();
      let reviewed = digest;
      const fetcher = async () => new Response(bytes, { headers: {
        "X-HighTex-Format-Digest": reviewed, "X-HighTex-Previous-Digest": "none", "X-HighTex-Latest-Only": "true",
      } });
      const run = () => runHxcCli(["review", "--category=7", "--revision=2", "--out=" + file],
        { ...capture.deps, env, fetcher });
      expect(await run()).toBe(1);
      expect(existsSync(file)).toBe(false);
      reviewed = sha;
      expect(await run()).toBe(0);
      expect(readFileSync(file).equals(bytes)).toBe(true);
      expect(capture.stdout.at(-1)).toContain("--digest=" + sha + " --previous=none --activate");
      expect(await run()).toBe(1);
    });
  });

  test("publish never activates implicitly and activate never clears a release", async () => {
    const calls: unknown[] = [];
    const capture = io();
    const fetcher = async (url: string, init: RequestInit) => {
      const payload = JSON.parse(String(init.body));
      calls.push([url.split("/").at(-1), payload]);
      return Response.json({ categoryId: 7, digest, activated: payload.activate ?? true });
    };
    const run = (...args: string[]) => runHxcCli([...args, "--category=7", "--previous=none"], { ...capture.deps, env, fetcher });
    expect(await run("activate")).toBe(2);
    expect(await run("publish", "--revision=1", "--digest=" + digest)).toBe(0);
    expect(capture.stdout.at(-1)).toContain("hxc:activate");
    expect(await run("activate", "--digest=" + digest)).toBe(0);
    expect(calls).toEqual([
      ["publish", { revision: 1, digest, previous: null, activate: false }],
      ["activate", { digest, previous: null }],
    ]);
  });

  test("rejects unsafe destinations, missing tokens and invalid flags before sending a request", async () => {
    const capture = io();
    let requests = 0;
    const fetcher = async () => {
      requests++;
      return Response.json({ message: "Draft changed" }, { status: 422 });
    };
    const args = ["status", "--category=7", "--json"];
    for (const config of [{ ...env, HIGHTEX_HXC_SERVER: "http://example.test" }, { ...env, HIGHTEX_HXC_TOKEN: "" }])
      expect(await runHxcCli(args, { ...capture.deps, env: config, fetcher })).toBe(2);
    expect(await runHxcCli(["publish", "--category=7", "--revision=1", "--digest=" + digest],
      { ...capture.deps, env, fetcher })).toBe(2);
    expect(requests).toBe(0);
    expect(await runHxcCli(args, { ...capture.deps, env, fetcher })).toBe(1);
    expect(capture.stdout.at(-1)).toContain("Draft changed");
    expect(capture.stdout.join("")).not.toContain(env.HIGHTEX_HXC_TOKEN);
  });
});
