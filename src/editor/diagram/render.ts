import MermaidWorker from "./mermaid.worker?worker&inline";
import createEncoder from "@jsquash/webp/codec/enc/webp_enc.js";
import wasm from "@jsquash/webp/codec/enc/webp_enc.wasm?url&inline";
import { defaultOptions } from "@jsquash/webp/meta.js";
import font from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?inline";
import { t } from "@/utils/lang";
import { sourceIssue } from "./source";

export class DiagramInputError extends Error { name = "DiagramInputError"; }

function renderSVG(content: string, signal: AbortSignal): Promise<string> {
  const worker = new MermaidWorker();
  let abort: () => void;
  return new Promise<string>((resolve, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.error) reject(new DiagramInputError(data.error));
      else resolve(data.svg);
    };
    worker.onerror = event => {
      event.preventDefault();
      reject(new Error(event.message || "Mermaid worker failed"));
    };
    worker.postMessage(content);
  }).finally(() => {
    signal.removeEventListener("abort", abort);
    worker.terminate();
  });
}

async function loadEncoder() {
  const wasmBinary = await (await fetch(wasm)).arrayBuffer();
  return createEncoder({ wasmBinary });
}
let encoder: ReturnType<typeof loadEncoder> | undefined;

// SVG remains an inert image resource. Never mount authored markup in the editor.
async function pixels(svg: string, signal: AbortSignal) {
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  if (!(root instanceof SVGSVGElement) || root.querySelector("script,foreignObject,image,a,iframe,object"))
    throw new DiagramInputError(t("diagram.unsafe"));
  const { width, height } = root.viewBox.baseVal;
  const w = Math.ceil(width * 3), h = Math.ceil(height * 3);
  if (!(w > 0 && h > 0 && w <= 8192 && h <= 8192 && w * h <= 16000000))
    throw new DiagramInputError(t("diagram.size"));
  root.setAttribute("width", String(w));
  root.setAttribute("height", String(h));
  root.style.removeProperty("max-width");
  const style = root.ownerDocument.createElementNS(root.namespaceURI, "style");
  style.textContent = `@font-face{font-family:Geist;src:url("${font}") format("woff2");font-weight:100 900}`;
  root.prepend(style);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(image, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderDiagram(content: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const issue = sourceIssue(content);
  if (issue) throw new DiagramInputError(t(issue));
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(10000)]);
  const svg = await renderSVG(content, deadline);
  deadline.throwIfAborted();
  const image = await pixels(svg, deadline);
  const module = await (encoder ??= loadEncoder().catch(error => {
    encoder = undefined;
    throw error;
  }));
  deadline.throwIfAborted();
  const bytes = module.encode(image.data, image.width, image.height, {
    ...defaultOptions, lossless: 1, exact: 1, near_lossless: 100,
  });
  deadline.throwIfAborted();
  if (!bytes) throw new Error("WebP encoding failed");
  return new Blob([new Uint8Array(bytes)], { type: "image/webp" });
}
