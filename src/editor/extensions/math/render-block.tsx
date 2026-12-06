import { renderToStaticMarkup } from "react-dom/server";
import { MathBlockPresentation } from "./presentation";
import { mathBlockFlowClass } from "./math-block-layout";

export function renderMathBlock(element: HTMLElement, number?: number | null) {
  const html = element.innerHTML;
  element.classList.add(mathBlockFlowClass);
  element.contentEditable = "false";
  element.innerHTML = renderToStaticMarkup(
    <MathBlockPresentation html={html} number={number} />,
  );
}
