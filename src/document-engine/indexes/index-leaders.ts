/** Fill the final title line to the page column; dots share one right-aligned rhythm. */
export function fillIndexLeaders(root: HTMLElement) {
  for (const row of root.querySelectorAll<HTMLElement>(".toc-row")) {
    const dots = row.querySelector<HTMLElement>(".toc-dots");
    const inner = row.querySelector<HTMLElement>(".toc-inner");
    if (!dots || !inner) continue;
    const text = row.querySelector<HTMLElement>(".toc-text");
    // Measure real period glyphs in the document font, as in the legacy index.
    // Reserve three before finding the final line so a long title keeps its leader.
    dots.style.width = "auto";
    dots.textContent = "...";
    const start = dots.getBoundingClientRect();
    const step = start.width / 3;
    if (!step) continue;
    const end = inner.getBoundingClientRect();
    const margin = Number.parseFloat(getComputedStyle(dots).marginLeft) || 0;
    if (text && !endsWithBreak(text)) {
      let right = finalLineRight(text);
      if (right !== undefined && end.right - right < start.width + margin) {
        const forced = breakBeforeLastWord(text);
        if (forced) {
          right = finalLineRight(text);
          if (right === undefined || end.right - right < start.width + margin) {
            forced.remove();
            text.normalize();
          }
        }
      }
    }
    const placed = dots.getBoundingClientRect();
    const width = Math.max(start.width, end.right - placed.left);
    // CSSOM rounds fractional widths in serialized style attributes.
    dots.style.setProperty("--leader-width", `${width}px`);
    dots.style.width = "var(--leader-width)";
    dots.textContent = ".".repeat(Math.max(3, Math.floor(width / step)));
  }
}

function endsWithBreak(text: HTMLElement) {
  const last = text.lastChild;
  if (!last) return false;
  if (last.nodeType === Node.ELEMENT_NODE) return (last as Element).matches("br");
  if (last.textContent?.trim()) return false;
  return text.lastElementChild?.matches("br") ?? false;
}

function finalLineRight(text: HTMLElement) {
  const range = text.ownerDocument.createRange();
  range.selectNodeContents(text);
  const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0);
  if (!rects.length) return undefined;
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  return Math.max(
    ...rects.filter((rect) => rect.bottom >= bottom - 1).map((rect) => rect.right),
  );
}

/** Keep the leader on a title's final line by moving that line's last word down. */
function breakBeforeLastWord(text: HTMLElement) {
  const document = text.ownerDocument;
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  let current: Node | null;
  while ((current = walker.nextNode())) {
    const node = current as Text;
    if (!node.data || node.parentElement?.closest(".katex")) continue;
    nodes.push(node);
  }
  let nodeIndex = nodes.length - 1;
  let offset = -1;
  while (nodeIndex >= 0) {
    const data = nodes[nodeIndex].data;
    let index = data.length - 1;
    while (index >= 0 && /\s/.test(data[index])) index--;
    if (index >= 0) {
      offset = index;
      break;
    }
    nodeIndex--;
  }
  if (nodeIndex < 0) return undefined;
  while (nodeIndex >= 0) {
    const node = nodes[nodeIndex];
    const data = node.data;
    while (offset >= 0) {
      if (/\s/.test(data[offset])) {
        let insert = offset + 1;
        while (insert < data.length && /\s/.test(data[insert])) insert++;
        const range = document.createRange();
        if (insert < data.length) range.setStart(node, insert);
        else range.setStartAfter(node);
        range.collapse(true);
        const br = document.createElement("br");
        range.insertNode(br);
        return br;
      }
      offset--;
    }
    nodeIndex--;
    if (nodeIndex >= 0) offset = nodes[nodeIndex].data.length - 1;
  }
  return undefined;
}
