import type { JSONContent } from "@tiptap/core";
import { renderDiagram } from "@/editor/diagram/render";
import { Storage } from "@/editor/storage";
import { createFigureImage } from "@/editor/utils/create-figure-image";

export async function diagramInput(): Promise<JSONContent[]> {
  const nodes: JSONContent[] = [];
  for (const [index, direction] of ["LR", "TD"].entries()) {
    const code = "flowchart " + direction + "\n  " +
      Array.from({length: 8}, (_, i) => `A${i}[Tahap ${i}]`).join(" --> ");
    const blob = await renderDiagram(code, new AbortController().signal);
    const src = await Storage.instance.assets.saveDiagram(blob, "fixture", code);
    const figure = createFigureImage(src, "Diagram tahap " + (index + 1));
    figure.content![0].attrs!.width = 520;
    nodes.push({
      type: "paragraph",
      content: [{ type: "text", text: "Urutan tahapan penelitian. ".repeat(index ? 4 : 62) }],
    }, figure);
  }
  return nodes;
}
