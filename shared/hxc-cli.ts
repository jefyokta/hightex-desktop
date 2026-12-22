export const HXC_CLI_SOURCE_MODES = ["folder", "folder-manifest", "archive"] as const;
export type HxcCliSourceMode = (typeof HXC_CLI_SOURCE_MODES)[number];

export interface HxcCliDocumentsRequest {
  readonly version: 1;
  readonly command: "documents";
  readonly resultPath: string;
}

export interface HxcCliCompileRequest {
  readonly version: 1;
  readonly command: "compile";
  readonly documentId: string;
  readonly source: string;
  readonly mode: HxcCliSourceMode;
  readonly categoryId?: number;
  readonly resourceVersion?: string;
  readonly minDesktopVersion?: string;
  readonly watermark?: boolean;
  readonly output: string;
  readonly resultPath: string;
}

/** One handshake binds a private live session to a single source and document. */
export interface HxcPreviewRequest extends Omit<HxcCliCompileRequest, "command" | "output"> {
  readonly command: "preview";
}

export type HxcCliRequest = HxcCliDocumentsRequest | HxcCliCompileRequest | HxcPreviewRequest;

const UUID =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const REQUEST_PATH = new RegExp(`^hightex-hxc-request-${UUID}\\.json$`);
const COMPILE_RESULT_PATH = new RegExp(`^hightex-hxc-result-${UUID}\\.json$`);
const DOCUMENTS_RESULT_PATH = new RegExp(
  `^hightex-hxc-documents-${UUID}\\.json$`,
);
const URL_PATH_PREFIX = "/request/";

function fileName(value: string) {
  const slash = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
  return value.slice(slash + 1);
}

export function isHxcCliRequestPath(value: string) {
  return REQUEST_PATH.test(fileName(value));
}

export function isHxcCliResultPath(
  value: string,
  command: HxcCliRequest["command"],
) {
  return (
    command === "documents" ? DOCUMENTS_RESULT_PATH : COMPILE_RESULT_PATH
  ).test(fileName(value));
}

export function buildHxcCliRequestUrl(requestPath: string) {
  const encoded = Buffer.from(requestPath, "utf8").toString("base64url");
  return `hightex://cli${URL_PATH_PREFIX}${encoded}`;
}

export function cliRequestPathFromUrl(value: string | URL) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (
    url.protocol !== "hightex:" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    url.hostname !== "cli" ||
    !url.pathname.startsWith(URL_PATH_PREFIX)
  )
    return undefined;
  const encoded = url.pathname.slice(URL_PATH_PREFIX.length);
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) return undefined;
  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8");
    if (!decoded || decoded.includes("\0")) return undefined;
    if (Buffer.from(decoded, "utf8").toString("base64url") !== encoded)
      return undefined;
    return decoded;
  } catch {
    return undefined;
  }
}
