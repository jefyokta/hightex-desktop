import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const lib = require("../tooling/vscode-hxc/lib.cjs");

function withTemp(run: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "hightex-vscode-hxc-"));
  try {
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function writeFile(path: string, contents = "") {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function writeSource(directory: string, options: { manifest?: boolean } = {}) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "format.json"), "{}");
  if (options.manifest) writeFileSync(join(directory, "manifest.json"), "{}");
}

describe("vscode-hxc argument builders", () => {
  test("adds identity flags only when the source needs them", () => {
    expect(
      lib.buildValidateArgs({
        source: "/tmp/source",
        needsIdentity: true,
        identity: {
          categoryId: 101,
          resourceVersion: "1.2.3",
          minDesktopVersion: "1.12.0",
        },
      }),
    ).toEqual([
      "validate",
      "/tmp/source",
      "--category=101",
      "--version=1.2.3",
      "--min-desktop=1.12.0",
      "--json",
    ]);

    expect(
      lib.buildValidateArgs({
        source: "/tmp/source",
        needsIdentity: false,
        identity: { categoryId: 101, resourceVersion: "1.2.3" },
        json: false,
      }),
    ).toEqual(["validate", "/tmp/source"]);
  });

  test("defaults resource version when identity is required", () => {
    expect(
      lib.buildValidateArgs({
        source: "/tmp/source",
        needsIdentity: true,
        identity: { categoryId: "7" },
      }),
    ).toEqual(["validate", "/tmp/source", "--category=7", "--version=0.0.0-dev", "--json"]);
  });

  test("rejects invalid identity values", () => {
    expect(() =>
      lib.buildValidateArgs({ source: "/tmp/source", needsIdentity: true, identity: {} }),
    ).toThrow("categoryId must be a positive integer");
    expect(() =>
      lib.buildValidateArgs({
        source: "/tmp/source",
        needsIdentity: true,
        identity: { categoryId: 1, minDesktopVersion: "1.12" },
      }),
    ).toThrow("minDesktopVersion must be a MAJOR.MINOR.PATCH version");
    expect(lib.isValidCategory("0")).toBe(false);
    expect(lib.isValidCategory("101")).toBe(true);
    expect(lib.isValidMinDesktop("1.12.0")).toBe(true);
    expect(lib.isValidMinDesktop("01.12.0")).toBe(false);
  });

  test("builds dev arguments with optional output", () => {
    expect(
      lib.buildDevArgs({
        source: "/tmp/source",
        needsIdentity: true,
        identity: { categoryId: 12, resourceVersion: "2.0.0", minDesktopVersion: "1.10.0" },
        documentId: "doc-1",
        out: "/tmp/out/preview.pdf",
      }),
    ).toEqual([
      "dev",
      "/tmp/source",
      "--document=doc-1",
      "--category=12",
      "--version=2.0.0",
      "--min-desktop=1.10.0",
      "--out=/tmp/out/preview.pdf",
    ]);

    expect(
      lib.buildDevArgs({
        source: "/tmp/source.hxc",
        documentId: "doc-2",
        identity: { categoryId: 12 },
      }),
    ).toEqual(["dev", "/tmp/source.hxc", "--document=doc-2"]);
  });

  test("requires a document id for dev", () => {
    expect(() => lib.buildDevArgs({ source: "/tmp/source", documentId: "  " })).toThrow(
      "documentId is required",
    );
  });

  test("builds document listing arguments", () => {
    expect(lib.buildDocumentsArgs({ json: true })).toEqual(["documents", "--json"]);
    expect(lib.buildDocumentsArgs({ json: false })).toEqual(["documents"]);
  });
});

describe("vscode-hxc source detection", () => {
  test("accepts folders, nested files and archives", () => {
    withTemp((root) => {
      const source = join(root, "source");
      writeSource(source);
      expect(lib.detectSource(source, [root])).toEqual({
        source: resolve(source),
        kind: "folder",
        needsIdentity: true,
      });

      const nested = join(source, "templates", "chapter.html");
      writeFile(nested);
      expect(lib.detectSource(nested, [root])).toEqual({
        source: resolve(source),
        kind: "folder",
        needsIdentity: true,
      });

      writeFile(join(source, "manifest.json"), "{}");
      expect(lib.detectSource(source, [root])).toEqual({
        source: resolve(source),
        kind: "folder",
        needsIdentity: false,
      });

      const archive = join(root, "release.hxc");
      writeFile(archive, "zip");
      expect(lib.detectSource(archive, [root])).toEqual({
        source: resolve(archive),
        kind: "archive",
        needsIdentity: false,
      });
    });
  });

  test("rejects unrelated paths and stops at the workspace boundary", () => {
    withTemp((root) => {
      expect(lib.detectSource(join(root, "missing"), [root])).toBeNull();

      const unrelated = join(root, "notes.txt");
      writeFile(unrelated);
      expect(lib.detectSource(unrelated, [root])).toBeNull();

      writeFile(join(root, "format.json"), "{}");
      const workspace = join(root, "workspace");
      const nested = join(workspace, "sub", "file.txt");
      writeFile(nested);
      expect(lib.detectSource(nested, [workspace])).toBeNull();
      expect(lib.detectSource(nested, [])).toEqual({
        source: resolve(root),
        kind: "folder",
        needsIdentity: true,
      });
    });
  });
});

describe("vscode-hxc CLI output parsing", () => {
  test("parses the last JSON validation line", () => {
    const success = lib.parseValidateOutput(
      'log line\n{"ok":true,"command":"validate","categoryId":101,"resourceVersion":"1.2.3","digest":"abc","bytes":10}\n',
    );
    expect(success.ok).toBe(true);
    expect(success.categoryId).toBe(101);
    expect(success.digest).toBe("abc");

    const failure = lib.parseValidateOutput(
      '{"ok":false,"command":"validate","error":{"message":"bad format","path":"format.json","reason":"missing"}}',
    );
    expect(failure.ok).toBe(false);
    expect(failure.error.message).toBe("bad format");
    expect(failure.error.path).toBe("format.json");
  });

  test("falls back to raw output for empty or non-JSON results", () => {
    expect(lib.parseValidateOutput("")).toEqual({
      ok: false,
      raw: true,
      error: { message: "Empty validation output" },
    });
    expect(lib.parseValidateOutput("usage: hxc validate\n")).toEqual({
      ok: false,
      raw: true,
      error: { message: "usage: hxc validate" },
    });
  });

  test("parses document lists, deduplicates ids, and sorts by update time", () => {
    const parsed = lib.parseDocumentsOutput(
      'log line\n' +
        JSON.stringify({
          ok: true,
          command: "documents",
          documents: [
            { id: "b", title: " Beta ", updatedAt: "2026-01-01T00:00:00.000Z" },
            { id: "a", title: "Alpha", updatedAt: "2026-01-03T00:00:00.000Z" },
            { id: "b", title: "Duplicate" },
            { id: " " },
          ],
        }),
    );
    expect(parsed).toEqual({
      ok: true,
      documents: [
        { id: "b", title: "Beta", updatedAt: "2026-01-01T00:00:00.000Z" },
        { id: "a", title: "Alpha", updatedAt: "2026-01-03T00:00:00.000Z" },
      ],
    });
    expect(lib.sortDocuments(parsed.documents).map((document: { id: string }) => document.id)).toEqual([
      "a",
      "b",
    ]);

    const failure = lib.parseDocumentsOutput(
      JSON.stringify({
        ok: false,
        command: "documents",
        error: { message: "renderer unavailable", causes: ["closed"] },
      }),
    );
    expect(failure).toEqual({
      ok: false,
      error: { message: "renderer unavailable", causes: ["closed"] },
    });
    expect(lib.parseDocumentsOutput("")).toEqual({
      ok: false,
      raw: true,
      error: { message: "Empty documents output" },
    });
    expect(lib.parseDocumentsOutput("not json")).toEqual({
      ok: false,
      raw: true,
      error: { message: "not json" },
    });
  });

  test("parses dev watch and save lines", () => {
    expect(lib.parseDevLine("Watching /tmp/source")).toEqual({
      type: "watching",
      path: "/tmp/source",
    });
    expect(lib.parseDevLine("Saved /tmp/out/My Preview.pdf\r")).toEqual({
      type: "saved",
      path: "/tmp/out/My Preview.pdf",
    });
    expect(lib.parseDevLine("other output")).toEqual({ type: "other", text: "other output" });
  });
});

describe("vscode-hxc validation diagnostics", () => {
  test("returns no diagnostics on success", () => {
    expect(lib.diagnosticsFromResult({ ok: true }, { source: "/tmp/source", kind: "folder" })).toEqual(
      [],
    );
  });

  test("appends causes and resolves in-source paths", () => {
    withTemp((root) => {
      const source = join(root, "source");
      writeSource(source);
      const template = join(source, "templates", "chapter.html");
      writeFile(template);

      const entries = lib.diagnosticsFromResult(
        {
          ok: false,
          error: {
            message: "template invalid",
            path: "templates/chapter.html",
            causes: ["unknown field", "slot missing"],
          },
        },
        { source, kind: "folder" },
      );
      expect(entries).toEqual([
        {
          filePath: template,
          message: "template invalid\nCaused by: unknown field\nCaused by: slot missing",
        },
      ]);
    });
  });

  test("falls back to format.json for traversal or missing files", () => {
    withTemp((root) => {
      const source = join(root, "source");
      writeSource(source);
      const outside = join(root, "outside.json");
      writeFile(outside, "{}");
      const format = join(source, "format.json");

      for (const errorPath of ["../outside.json", outside, "missing.json"]) {
        const entries = lib.diagnosticsFromResult(
          { ok: false, error: { message: "bad", path: errorPath } },
          { source, kind: "folder" },
        );
        expect(entries).toEqual([{ filePath: format, message: "bad" }]);
      }

      const noFormat = join(root, "empty-source");
      mkdirSync(noFormat, { recursive: true });
      expect(
        lib.diagnosticsFromResult(
          { ok: false, error: { reason: "missing format" } },
          { source: noFormat, kind: "folder" },
        ),
      ).toEqual([{ filePath: null, message: "missing format" }]);
    });
  });

  test("uses archive path when present", () => {
    withTemp((root) => {
      const archive = join(root, "release.hxc");
      writeFile(archive, "zip");
      expect(
        lib.diagnosticsFromResult(
          { ok: false, error: { message: "bad archive" } },
          { source: archive, kind: "archive" },
        ),
      ).toEqual([{ filePath: archive, message: "bad archive" }]);
      expect(
        lib.diagnosticsFromResult(
          { ok: false, error: { message: "gone" } },
          { source: join(root, "missing.hxc"), kind: "archive" },
        ),
      ).toEqual([{ filePath: null, message: "gone" }]);
    });
  });
});

describe("vscode-hxc CLI resolution", () => {
  test("prefers explicit setting then workspace then adjacent tooling", () => {
    withTemp((root) => {
      const workspace = join(root, "workspace");
      const configured = join(root, "custom-hxc.ts");
      writeFile(configured);
      expect(lib.resolveCliPath(configured, [workspace], join(root, "ext"))).toBe(configured);

      const workspaceCli = join(workspace, "tooling", "hxc.ts");
      writeFile(workspaceCli);
      expect(lib.resolveCliPath("", [workspace], join(root, "ext"))).toBe(workspaceCli);
      expect(lib.resolveCliPath("tooling/hxc.ts", [workspace], join(root, "ext"))).toBe(
        workspaceCli,
      );
    });

    withTemp((root) => {
      const cli = join(root, "tooling", "hxc.ts");
      writeFile(cli);
      const extensionDir = join(root, "tooling", "vscode-hxc");
      mkdirSync(extensionDir, { recursive: true });
      expect(lib.resolveCliPath("", [], extensionDir)).toBe(cli);
    });
  });

  test("reports missing configured or discoverable CLI", () => {
    withTemp((root) => {
      const missing = join(root, "missing.ts");
      expect(() => lib.resolveCliPath(missing, [root], join(root, "ext"))).toThrow(
        `HXC CLI not found at hightexHxc.cliPath: ${missing}`,
      );
      expect(() => lib.resolveCliPath("", [root], join(root, "no-tooling"))).toThrow(
        "HXC CLI tooling/hxc.ts was not found",
      );
    });
  });
});

describe("vscode-hxc preview output paths", () => {
  test("returns a deterministic sanitized path outside the source folder", () => {
    withTemp((root) => {
      const temp = join(root, "temp");
      const source = join(root, "source");
      writeSource(source);
      const first = lib.previewOutPath(temp, source, "doc/with spaces?", "folder");
      const second = lib.previewOutPath(temp, source, "doc/with spaces?", "folder");
      expect(first).toBe(second);
      expect(first.startsWith(join(temp, "hightex-hxc-preview", "vscode"))).toBe(true);
      expect(first.endsWith(join("doc_with_spaces.pdf"))).toBe(true);
      expect(first.startsWith(resolve(source))).toBe(false);
    });
  });

  test("sanitizes document ids and rejects output inside the source folder", () => {
    expect(lib.sanitizeDocumentId("...doc/with:chars...")).toBe("doc_with_chars");
    expect(lib.sanitizeDocumentId("///")).toBe("document");

    withTemp((root) => {
      const source = join(root, "source");
      writeSource(source);
      expect(() => lib.previewOutPath(source, source, "doc", "folder")).toThrow(
        "Preview output must be outside the source folder",
      );
      expect(() => lib.previewOutPath(root, source, "   ", "folder")).toThrow(
        "documentId is required",
      );
    });
  });
});

test("live HTML streams updates while PDF keeps its original command", () => {
  const options = { source: "/source", documentId:"doc", watermark:true };
  const out = lib.previewOutPath("/temp", options.source, options.documentId, "folder", "html");
  expect(out.endsWith("/doc.json")).toBe(true);
  expect(lib.buildDevArgs({ ...options, out, preview:"html" })).toEqual([
    "dev","/source","--document=doc","--preview=html","--json","--watermark","--out="+out,
  ]);
  expect(lib.buildDevArgs({ ...options, preview:"pdf" })).toEqual([
    "dev","/source","--document=doc","--watermark",
  ]);
});
