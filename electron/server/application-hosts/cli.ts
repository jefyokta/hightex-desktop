import { lstatSync, readFileSync, unlinkSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { Application } from "@main/main/application";
import { CLIService, writeCliResult } from "../../service/cli-service";
import { CategoryDesktopVersion } from "../../../src/document-engine/category/desktop-version";
import { describeError } from "../../../src/exception/error-description";
import {
  HXC_CLI_SOURCE_MODES,
  cliRequestPathFromUrl,
  isHxcCliRequestPath,
  isHxcCliResultPath,
  type HxcCliCompileRequest,
  type HxcCliRequest,
  type HxcCliSourceMode,
} from "../../../shared/hxc-cli";
import { Router } from "./contract";

const MAX_REQUEST_BYTES = 64 * 1024;
const COMPILE_KEYS = new Set([
  "version",
  "command",
  "documentId",
  "source",
  "mode",
  "categoryId",
  "resourceVersion",
  "minDesktopVersion",
  "watermark",
  "output",
  "resultPath",
]);
const DOCUMENTS_KEYS = new Set(["version", "command", "resultPath"]);

function requireString(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`CLI request field ${field} must be a non-empty string`);
  return value;
}

function requirePath(value: unknown, field: string) {
  const path = requireString(value, field);
  if (!isAbsolute(path))
    throw new Error(`CLI request field ${field} must be an absolute path`);
  return path;
}

function requireResultPath(value: unknown, command: HxcCliRequest["command"]) {
  const path = requirePath(value, "resultPath");
  if (!isHxcCliResultPath(path, command))
    throw new Error("CLI request result path is not allowed");
  return path;
}

function parseRequest(raw: string): HxcCliRequest {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("CLI request is not valid JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("CLI request must be an object");
  const record = value as Record<string, unknown>;
  if (record.version !== 1) throw new Error("Unsupported CLI request version");

  if (record.command === "documents") {
    for (const key of Object.keys(record))
      if (!DOCUMENTS_KEYS.has(key))
        throw new Error(`Unknown CLI request field ${key}`);
    return {
      version: 1,
      command: "documents",
      resultPath: requireResultPath(record.resultPath, "documents"),
    };
  }

  if (record.command !== "compile" && record.command !== "preview")
    throw new Error("Unsupported CLI request command");
  for (const key of Object.keys(record))
    if (!COMPILE_KEYS.has(key) || (record.command === "preview" && key === "output"))
      throw new Error(`Unknown CLI request field ${key}`);

  const documentId = requireString(record.documentId, "documentId");
  if (documentId.length > 512 || documentId.trim() !== documentId)
    throw new Error("CLI request field documentId is invalid");
  const source = requirePath(record.source, "source");
  const mode = record.mode;
  if (
    typeof mode !== "string" ||
    !HXC_CLI_SOURCE_MODES.includes(mode as HxcCliSourceMode)
  )
    throw new Error("CLI request field mode is invalid");
  const sourceMode = mode as HxcCliSourceMode;
  const resultPath = requireResultPath(record.resultPath, record.command);
  const output = record.command === "compile" ? requirePath(record.output, "output") : undefined;
  if (record.watermark !== undefined && typeof record.watermark !== "boolean")
    throw new Error("CLI request field watermark must be a boolean");

  const base = {
    version: 1 as const, documentId, source, mode: sourceMode, resultPath,
    ...(record.watermark === true && { watermark: true }),
    ...(output === undefined ? { command: "preview" as const } : { command: "compile" as const, output }),
  };
  if (sourceMode === "folder") {
    if (
      typeof record.categoryId !== "number" ||
      !Number.isSafeInteger(record.categoryId) ||
      record.categoryId < 1
    )
      throw new Error("CLI request field categoryId must be a positive integer");
    const resourceVersion = requireString(
      record.resourceVersion,
      "resourceVersion",
    );
    if (
      record.minDesktopVersion !== undefined &&
      (typeof record.minDesktopVersion !== "string" ||
        !CategoryDesktopVersion.isMinimum(record.minDesktopVersion))
    )
      throw new Error("CLI request field minDesktopVersion is invalid");
    const inside = relative(resolve(source), resolve(output ?? resultPath));
    if (
      inside === "" ||
      (inside !== ".." &&
        !inside.startsWith(`..${sep}`) &&
        !isAbsolute(inside))
    )
      throw new Error("CLI request output must be outside the source folder");
    return {
      ...base,
      categoryId: record.categoryId,
      resourceVersion,
      ...(record.minDesktopVersion !== undefined && {
        minDesktopVersion: record.minDesktopVersion,
      }),
    };
  }

  if (
    record.categoryId !== undefined ||
    record.resourceVersion !== undefined ||
    record.minDesktopVersion !== undefined
  )
    throw new Error("Identity fields apply only to source folders");
  return base;
}

function readRequest(requestPath: string) {
  let info;
  try {
    info = lstatSync(requestPath);
  } catch {
    throw new Error("CLI request file was not found");
  }
  if (info.isSymbolicLink() || !info.isFile())
    throw new Error("CLI request must be a regular file");
  if (info.size > MAX_REQUEST_BYTES)
    throw new Error("CLI request file is too large");
  const raw = readFileSync(requestPath, "utf8");
  try {
    unlinkSync(requestPath);
  } catch {
    throw new Error("Could not consume the CLI request file");
  }
  return parseRequest(raw);
}

function compileArgs(request: HxcCliCompileRequest) {
  const args = [
    "compile",
    request.documentId,
    `--category-format=${request.source}`,
    `--out=${request.output}`,
    `--result=${request.resultPath}`,
  ];
  if (request.watermark) args.push("--watermark");
  if (request.mode === "folder") {
    if (request.categoryId !== undefined)
      args.push(`--category=${request.categoryId}`);
    args.push(`--version=${request.resourceVersion}`);
    if (request.minDesktopVersion !== undefined)
      args.push(`--min-desktop=${request.minDesktopVersion}`);
  }
  return args;
}

export class CliRouter extends Router {
  private queue: Promise<void> = Promise.resolve();

  async handle(url: URL): Promise<Response> {
    const requestPath = cliRequestPathFromUrl(url);
    if (
      !requestPath ||
      !isAbsolute(requestPath) ||
      !isHxcCliRequestPath(requestPath)
    )
      return new Response("Invalid CLI request URL", { status: 400 });

    let request: HxcCliRequest;
    try {
      request = readRequest(requestPath);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return new Response(message, {
        status: message.includes("not found") ? 404 : 400,
      });
    }
    return await this.enqueue(() => this.process(request));
  }

  private enqueue(task: () => Promise<Response>) {
    const run = this.queue.then(task, task);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async process(request: HxcCliRequest): Promise<Response> {
    const writeFailure = (details: ReturnType<typeof describeError>) => {
      try {
        writeCliResult(
          request.resultPath,
          request.command === "documents"
            ? { ok: false, error: details }
            : { ok: false, documentId: request.documentId, error: details },
        );
      } catch (error) {
        console.error(
          `Could not write CLI result: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    };

    const window = Application.instance?.window;
    if (!window || window.isDestroyed()) {
      const details = { message: "HighTex Desktop window is not available" };
      writeFailure(details);
      return new Response(details.message, { status: 503 });
    }

    if (request.command === "preview") {
      try {
        const { startHxcPreview } = await import("../../service/hxc-preview");
        await startHxcPreview(request, window);
        return new Response("OK");
      } catch (error) {
        const details = describeError(error);
        writeFailure(details);
        return new Response(details.message, { status: 500 });
      }
    }
    const args =
      request.command === "documents"
        ? ["documents", `--result=${request.resultPath}`]
        : compileArgs(request);
    try {
      await new CLIService(args, window, { setExitCode: false }).handle();
      return new Response("OK");
    } catch (error) {
      const details = describeError(error);
      writeFailure(details);
      return new Response(details.message, { status: 500 });
    }
  }
}
