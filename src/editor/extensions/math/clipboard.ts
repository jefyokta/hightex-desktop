import { MathMLToLaTeX } from "mathml-to-latex";
import { normalizeMathSelection, type MathTransformMode } from "../../utils/transform-math";

export type Formula = { latex: string; mode: MathTransformMode };

export function delimitedFormula(input: string): Formula | undefined {
  const text = input.trim();
  const latex = normalizeMathSelection(text);
  if (!latex || latex === text) return;
  return { latex, mode: text.startsWith("$$") || text.startsWith("\\[") ? "block" : "inline" };
}

export function pastedFormula(data: DataTransfer): Formula | undefined {
  const html = data.getData("text/html");
  const plain = data.getData("text/plain").trim();
  if (data.types.includes("application/x-hightex-cut") || data.files.length ||
      /data-(pm-slice|math-inline|latex)\s*=/i.test(html)) return;
  const xml = data.getData("application/mathml+xml") || data.getData("application/mathml")
    || (/^<math[\s>]/i.test(plain) ? plain : "");
  const tex = data.getData("application/x-latex") || data.getData("text/x-tex") || data.getData("text/latex");
  const markup = html || xml;
  let mode: MathTransformMode = "inline";
  let formula: Element | null = null;
  if (/<math[\s>]/i.test(markup)) {
    // Template content stays inert. Never mount clipboard nodes or load resources.
    const template = document.createElement("template");
    template.innerHTML = markup;
    const root = template.content;
    if (root.querySelectorAll("math").length !== 1) return;
    formula = root.querySelector("math")!;
    const wrapper = formula.closest(".katex") ?? formula;
    mode = formula.getAttribute("display") === "block" || wrapper.closest(".katex-display") ? "block" : "inline";
    wrapper.remove();
    if (root.textContent?.trim() || root.querySelector("img,video,svg,table")) return;
    const annotation = formula.querySelector('annotation[encoding="application/x-tex"],annotation[encoding="application/x-latex"]');
    if (annotation?.textContent?.trim()) return { latex: normalizeMathSelection(annotation.textContent), mode };
  }
  if (tex.trim()) return delimitedFormula(tex) ?? { latex: tex.trim(), mode };
  if (!formula) return delimitedFormula(plain);
  try {
    const latex = MathMLToLaTeX.convert(formula.outerHTML).trim();
    if (latex) return { latex, mode };
  } catch {
    // Allow ordinary paste to preserve the original input when conversion fails.
  }
}
