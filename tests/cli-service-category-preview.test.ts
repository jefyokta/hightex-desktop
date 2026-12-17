import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CategoryFormat } from "../src/document-engine/category";
import { describeError } from "../src/exception/error-description";
import { categoryFixture, categoryFixtureFiles } from "./helpers/category-archive.cjs";
import { loadSource } from "./helpers/load-source";

type Preview = CategoryPackageArchive;

async function harness() {
  const root = await mkdtemp(join(tmpdir(), "hightex-cli-service-"));
  const generated: { id: string; preview?: Preview }[] = [];
  const errors: string[] = [];
  const proc = { pid: process.pid, exitCode: 0 as number | undefined };
  const pdf = new Uint8Array([37, 80, 68, 70]);

  class PDFService {
    async generate(
      id: string,
      _progress?: (message: string, percent: number) => void,
      preview?: Preview,
    ) {
      generated.push({ id, preview });
      return pdf;
    }
  }

  const { CLIService } = loadSource<typeof import("../electron/service/cli-service")>(
    new URL("../electron/service/cli-service.ts", import.meta.url),
    {
      electron: {
        app: { getPath: () => root },
        ipcMain: { once() {}, removeListener() {} },
        BrowserWindow: class {},
      },
      "node:crypto": await import("node:crypto"),
      "node:path": await import("node:path"),
      "node:fs": await import("node:fs"),
      "./pdf-service": { PDFService },
      "@main/utilities/stripped-arg": await import("../electron/utilities/stripped-arg"),
      "@main/database/models/snapshot": {
        Snapshot: { with: () => ({ find: () => undefined }) },
      },
      "../../src/exception/error-description": { describeError },
      "../utilities/category-preview-input": await import(
        "../electron/utilities/category-preview-input"
      ),
    },
    {
      TextEncoder,
      Uint8Array,
      console: { error: (...args: unknown[]) => errors.push(args.join(" ")), log() {} },
      process: proc,
    },
  );

  return {
    root,
    generated,
    errors,
    proc,
    CLIService,
    async compile(args: string[], documents = [{ id: "doc-1", title: "Sample" }]) {
      generated.length = 0;
      errors.length = 0;
      proc.exitCode = 0;
      const service = new CLIService(["compile", ...args], null);
      (service as unknown as { getDocuments: () => Promise<unknown> }).getDocuments = async () =>
        documents;
      await service.handle();
    },
    async cleanup() {
      await rm(root, { recursive: true, force: true });
    },
  };
}

async function sourceFolder(root: string, categoryId = 1, resourceVersion = "1.0.0") {
  const directory = join(root, "source");
  const files = { ...categoryFixtureFiles(categoryId, resourceVersion) };
  delete files["manifest.json"];
  for (const [path, bytes] of Object.entries(files)) {
    const absolute = join(directory, ...path.split("/"));
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, bytes);
  }
  return directory;
}

async function readResult(path: string) {
  return JSON.parse(await readFile(path, "utf8")) as CategoryCompileResult;
}

describe("CLIService compile category preview", () => {
  test("compiles a source folder, writes the PDF atomically, and reports the result", async () => {
    const ctx = await harness();
    try {
      const source = await sourceFolder(ctx.root);
      const output = join(ctx.root, "preview.pdf");
      const resultPath = join(ctx.root, "result.json");
      await ctx.compile([
        "doc-1",
        `--category-format=${source}`,
        "--category=5",
        `--out=${output}`,
        `--result=${resultPath}`,
      ]);

      expect(ctx.proc.exitCode).toBe(0);
      expect(ctx.generated).toHaveLength(1);
      expect(ctx.generated[0].id).toBe("doc-1");
      const preview = ctx.generated[0].preview!;
      expect(preview.identity).toMatchObject({ categoryId: 5, resourceVersion: "0.0.0-dev" });
      const format = await CategoryFormat.read(preview.bytes, preview.identity);
      expect(format.category.id).toBe(5);
      expect(new Uint8Array(await readFile(output))).toEqual(new Uint8Array([37, 80, 68, 70]));

      expect(await readResult(resultPath)).toEqual({
        ok: true,
        documentId: "doc-1",
        output,
        categoryId: 5,
        resourceVersion: "0.0.0-dev",
        digest: preview.identity.digest,
      });
      expect((await readdir(ctx.root)).filter((name) => name.includes(".tmp"))).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  test("writes a structured failure result when the folder is invalid", async () => {
    const ctx = await harness();
    try {
      const source = await sourceFolder(ctx.root);
      await rm(join(source, "print.css"));
      const output = join(ctx.root, "preview.pdf");
      const resultPath = join(ctx.root, "result.json");
      await ctx.compile([
        "doc-1",
        `--category-format=${source}`,
        "--category=5",
        `--out=${output}`,
        `--result=${resultPath}`,
      ]);

      expect(ctx.proc.exitCode).toBe(1);
      expect(ctx.generated).toHaveLength(0);
      const result = await readResult(resultPath);
      expect(result.ok).toBe(false);
      expect(result.documentId).toBe("doc-1");
      expect(result.error?.message).toContain("print.css");
      expect((await readdir(ctx.root)).filter((name) => name.includes(".tmp"))).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  test("accepts a packaged .hxc archive", async () => {
    const ctx = await harness();
    try {
      const archivePath = join(ctx.root, "category-1.hxc");
      await writeFile(archivePath, categoryFixture(1, "1.0.0"));
      const output = join(ctx.root, "preview.pdf");
      const resultPath = join(ctx.root, "result.json");
      await ctx.compile([
        "doc-1",
        `--category-format=${archivePath}`,
        `--out=${output}`,
        `--result=${resultPath}`,
      ]);

      expect(ctx.generated).toHaveLength(1);
      expect(ctx.generated[0].preview?.identity).toMatchObject({
        categoryId: 1,
        resourceVersion: "1.0.0",
      });
      const result = await readResult(resultPath);
      expect(result.ok).toBe(true);
      expect(result.categoryId).toBe(1);
      expect(result.resourceVersion).toBe("1.0.0");
    } finally {
      await ctx.cleanup();
    }
  });

  test("reports a missing document id through the result file", async () => {
    const ctx = await harness();
    try {
      const resultPath = join(ctx.root, "result.json");
      await ctx.compile([`--result=${resultPath}`], []);
      expect(await readResult(resultPath)).toMatchObject({
        ok: false,
        documentId: "",
        error: { message: "Missing Document Id" },
      });
      expect(ctx.generated).toHaveLength(0);
    } finally {
      await ctx.cleanup();
    }
  });
});

describe("CLIService documents result", () => {
  test("writes documents and structured failures for --result", async () => {
    const ctx = await harness();
    try {
      const resultPath = join(ctx.root, "documents.json");
      const service = new ctx.CLIService(["documents", `--result=${resultPath}`], null);
      const stub = service as unknown as { getDocuments: () => Promise<unknown> };
      stub.getDocuments = async () => [
        {
          id: "doc-1",
          title: "Sample",
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
      ];
      await service.handle();
      expect(ctx.proc.exitCode).toBe(0);
      expect(await readResult(resultPath)).toEqual({
        ok: true,
        documents: [
          {
            id: "doc-1",
            title: "Sample",
            updatedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      });

      const failurePath = join(ctx.root, "documents-failure.json");
      const failing = new ctx.CLIService(["documents", `--result=${failurePath}`], null);
      (failing as unknown as { getDocuments: () => Promise<unknown> }).getDocuments =
        async () => {
          throw new Error("renderer unavailable");
        };
      ctx.proc.exitCode = 0;
      ctx.errors.length = 0;
      await failing.handle();
      expect(ctx.proc.exitCode).toBe(1);
      expect(ctx.errors.join("\n")).toContain("renderer unavailable");
      expect(await readResult(failurePath)).toEqual({
        ok: false,
        error: { message: "renderer unavailable" },
      });
    } finally {
      await ctx.cleanup();
    }
  });
});
