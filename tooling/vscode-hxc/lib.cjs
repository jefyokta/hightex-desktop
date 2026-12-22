"use strict";

const { createHash } = require("node:crypto");
const { statSync } = require("node:fs");
const { dirname, isAbsolute, join, relative, resolve, sep } = require("node:path");

const DEFAULT_VERSION = "0.0.0-dev";

function existingFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function statSafe(path) {
  try {
    return statSync(path);
  } catch {
    return null;
  }
}

function isSameOrInside(root, candidate) {
  const rel = relative(resolve(root), resolve(candidate));
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function isInside(root, candidate) {
  const rel = relative(resolve(root), resolve(candidate));
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function isValidCategory(value) {
  const text = String(value ?? "").trim();
  return /^[1-9][0-9]*$/.test(text) && Number.isSafeInteger(Number(text));
}

function isValidMinDesktop(value) {
  return /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(String(value ?? ""));
}

function identityFlags(needsIdentity, identity = {}) {
  if (!needsIdentity) return [];
  if (!isValidCategory(identity.categoryId))
    throw new Error("categoryId must be a positive integer");
  const rawVersion = identity.resourceVersion;
  const version =
    rawVersion === undefined || rawVersion === null || String(rawVersion).trim() === ""
      ? DEFAULT_VERSION
      : String(rawVersion).trim();
  const flags = [`--category=${String(identity.categoryId).trim()}`, `--version=${version}`];
  if (identity.minDesktopVersion !== undefined && identity.minDesktopVersion !== null) {
    const min = String(identity.minDesktopVersion).trim();
    if (min) {
      if (!isValidMinDesktop(min))
        throw new Error("minDesktopVersion must be a MAJOR.MINOR.PATCH version");
      flags.push(`--min-desktop=${min}`);
    }
  }
  return flags;
}

function buildValidateArgs({ source, needsIdentity = false, identity = {}, json = true }) {
  const args = ["validate", source, ...identityFlags(needsIdentity, identity)];
  if (json) args.push("--json");
  return args;
}

function buildDocumentsArgs({ json = true } = {}) {
  const args = ["documents"];
  if (json) args.push("--json");
  return args;
}

function buildDevArgs({
  source,
  needsIdentity = false,
  identity = {},
  documentId,
  out,
  watermark = false,
  preview = "pdf",
}) {
  if (!documentId || !String(documentId).trim()) throw new Error("documentId is required");
  const args = ["dev", source, `--document=${String(documentId)}`];
  args.push(...identityFlags(needsIdentity, identity));
  if (preview === "html") args.push("--preview=html", "--json");
  if (watermark) args.push("--watermark");
  if (out !== undefined && out !== null && String(out).trim()) args.push(`--out=${out}`);
  return args;
}

function findHxcFolder(startDir, workspaceFolders = []) {
  const roots = workspaceFolders.map((folder) => resolve(folder));
  const boundary = roots
    .filter((root) => isSameOrInside(root, startDir))
    .sort((left, right) => right.length - left.length)[0];
  let current = resolve(startDir);
  while (true) {
    if (existingFile(join(current, "format.json"))) return current;
    if (boundary !== undefined && current === boundary) return undefined;
    const parent = dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

function detectSource(targetPath, workspaceFolders = []) {
  if (!targetPath) return null;
  const absolute = resolve(targetPath);
  const info = statSafe(absolute);
  if (!info) return null;
  if (info.isFile()) {
    if (absolute.toLowerCase().endsWith(".hxc"))
      return { source: absolute, kind: "archive", needsIdentity: false };
    const folder = findHxcFolder(dirname(absolute), workspaceFolders);
    if (!folder) return null;
    return {
      source: folder,
      kind: "folder",
      needsIdentity: !existingFile(join(folder, "manifest.json")),
    };
  }
  if (info.isDirectory()) {
    if (
      !existingFile(join(absolute, "format.json")) &&
      !existingFile(join(absolute, "manifest.json"))
    )
      return null;
    return {
      source: absolute,
      kind: "folder",
      needsIdentity: !existingFile(join(absolute, "manifest.json")),
    };
  }
  return null;
}

function parseValidateOutput(stdout) {
  const lines = String(stdout ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length)
    return { ok: false, raw: true, error: { message: "Empty validation output" } };
  const last = lines[lines.length - 1];
  try {
    const parsed = JSON.parse(last);
    if (parsed && typeof parsed === "object" && typeof parsed.ok === "boolean") return parsed;
  } catch {}
  return { ok: false, raw: true, error: { message: last } };
}

function parseDocumentsOutput(stdout) {
  const lines = String(stdout ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length)
    return { ok: false, raw: true, error: { message: "Empty documents output" } };
  const last = lines[lines.length - 1];
  let parsed;
  try {
    parsed = JSON.parse(last);
  } catch {
    return { ok: false, raw: true, error: { message: last } };
  }
  if (!parsed || typeof parsed !== "object")
    return { ok: false, raw: true, error: { message: last } };
  if (parsed.ok === false) {
    const error =
      parsed.error && typeof parsed.error === "object"
        ? parsed.error
        : { message: "Could not read documents" };
    return { ok: false, error };
  }
  if (parsed.ok === true && Array.isArray(parsed.documents)) {
    const documents = [];
    const seen = new Set();
    for (const item of parsed.documents) {
      if (!item || typeof item.id !== "string" || !item.id.trim()) continue;
      const id = item.id.trim();
      if (seen.has(id)) continue;
      seen.add(id);
      const entry = { id, title: typeof item.title === "string" ? item.title.trim() : "" };
      if (typeof item.updatedAt === "string") entry.updatedAt = item.updatedAt;
      documents.push(entry);
    }
    return { ok: true, documents };
  }
  return { ok: false, raw: true, error: { message: last } };
}

function sortDocuments(documents) {
  const time = (document) => {
    if (!document || !document.updatedAt) return 0;
    const value = new Date(document.updatedAt).getTime();
    return Number.isFinite(value) ? value : 0;
  };
  return [...(Array.isArray(documents) ? documents : [])].sort((left, right) => {
    const updated = time(right) - time(left);
    if (updated) return updated;
    const byTitle = String(left.title ?? "").localeCompare(String(right.title ?? ""), "id", {
      numeric: true,
      sensitivity: "base",
    });
    if (byTitle) return byTitle;
    return String(left.id ?? "").localeCompare(String(right.id ?? ""));
  });
}

function parseDevLine(line) {
  const text = String(line ?? "").replace(/\r$/, "");
  if (text.startsWith("Watching "))
    return { type: "watching", path: text.slice("Watching ".length) };
  if (text.startsWith("Saved "))
    return { type: "saved", path: text.slice("Saved ".length) };
  return { type: "other", text };
}

function diagnosticsFromResult(result, target) {
  if (!result || result.ok === true) return [];
  const error =
    result.error && typeof result.error === "object"
      ? result.error
      : { message: "HXC validation failed" };
  const parts = [error.message || error.reason || "HXC validation failed"];
  if (Array.isArray(error.causes)) {
    for (const cause of error.causes) if (cause) parts.push(`Caused by: ${cause}`);
  }
  const message = parts.join("\n");
  const source = resolve(target.source);
  let filePath = null;
  if (target.kind === "archive") {
    filePath = existingFile(source) ? source : null;
  } else {
    const fallback = existingFile(join(source, "format.json"))
      ? join(source, "format.json")
      : null;
    if (error.path) {
      const raw = String(error.path);
      const candidate = isAbsolute(raw) ? resolve(raw) : resolve(source, raw);
      if (isInside(source, candidate) && existingFile(candidate)) filePath = candidate;
      else filePath = fallback;
    } else {
      filePath = fallback;
    }
  }
  return [{ filePath, message }];
}

function resolveCliPath(settingPath, workspaceFolders = [], extensionDir = __dirname) {
  const configured = String(settingPath ?? "").trim();
  if (configured) {
    const base = workspaceFolders.length ? workspaceFolders[0] : process.cwd();
    const candidate = isAbsolute(configured)
      ? resolve(configured)
      : resolve(base, configured);
    if (!existingFile(candidate))
      throw new Error(`HXC CLI not found at hightexHxc.cliPath: ${candidate}`);
    return candidate;
  }
  for (const folder of workspaceFolders) {
    const candidate = resolve(folder, "tooling", "hxc.ts");
    if (existingFile(candidate)) return candidate;
  }
  const adjacent = resolve(extensionDir, "..", "hxc.ts");
  if (existingFile(adjacent)) return adjacent;
  throw new Error(
    "HXC CLI tooling/hxc.ts was not found. Open the HighTex Desktop checkout or set hightexHxc.cliPath.",
  );
}

function sanitizeDocumentId(documentId) {
  const base = String(documentId)
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "");
  return base || "document";
}

function previewOutPath(tempDir, source, documentId, kind = "folder", preview = "pdf") {
  if (!documentId || !String(documentId).trim()) throw new Error("documentId is required");
  const sourcePath = resolve(source);
  const hash = createHash("sha256").update(sourcePath).digest("hex").slice(0, 12);
  const output = resolve(
    tempDir,
    "hightex-hxc-preview",
    "vscode",
    hash,
    `${sanitizeDocumentId(documentId)}.${preview === "html" ? "json" : "pdf"}`,
  );
  if (kind !== "archive" && isSameOrInside(sourcePath, output))
    throw new Error("Preview output must be outside the source folder");
  if (output === sourcePath) throw new Error("Preview output must be outside the source file");
  return output;
}

module.exports = {
  DEFAULT_VERSION,
  buildDevArgs,
  buildDocumentsArgs,
  buildValidateArgs,
  detectSource,
  diagnosticsFromResult,
  isValidCategory,
  isValidMinDesktop,
  parseDevLine,
  parseDocumentsOutput,
  parseValidateOutput,
  previewOutPath,
  resolveCliPath,
  sanitizeDocumentId,
  sortDocuments,
};
