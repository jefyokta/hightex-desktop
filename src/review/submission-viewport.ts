import { documentLinkTarget } from "../../shared/document-link";
import { useIPC } from "@/hooks/use-ipc";
import styles from "@/css/submission-viewport.css?inline";

/** Show contiguous pages as one clipped section without copying a chapter per page. */
export function installSubmissionViewport(root: HTMLElement, input: EditorPDFSnapshot) {
  const contexts = Array.from(root.querySelectorAll<HTMLElement>("[data-print-context]"));
  const chrome = Array.from(root.querySelectorAll<HTMLElement>("[data-page-chrome]"));
  const { views } = input.projection;
  const css = document.createElement("style");
  css.textContent = styles;
  const sheets = document.createDocumentFragment();
  for (let index = 0; index < views.length;) {
    const first = views[index];
    const { width, height, stride } = input.projection.contexts[first.context];
    const section = document.createElement("section");
    section.dataset.printViewport = "";
    const source = contexts[first.context];
    const content = source.parentElement?.hasAttribute("data-context-bank")
      ? source : source.cloneNode(true) as HTMLElement;
    content.style.top = `${-(first.page - 1) * stride}px`;
    section.append(content);
    const start = index;
    do {
      const page = chrome[index];
      page.style.cssText = `top:${(index - start) * stride}px;width:${width}px;height:${height}px`;
      section.append(page);
      index++;
    } while (views[index]?.context === first.context && views[index].page === first.page + index - start);
    section.style.width = width + "px";
    section.style.height = ((index - start - 1) * stride + height) + "px";
    sheets.append(section);
  }
  root.replaceChildren(sheets);
  root.querySelectorAll<HTMLElement>("[inert]").forEach(node => node.inert = false);
  root.querySelectorAll<HTMLElement>("[contenteditable]").forEach(node => node.contentEditable = "false");
  const destinations = new Map(input.projection.targets.map(target => [target.id, target]));
  const follow = (event: MouseEvent) => {
    const link = event.target instanceof Element && event.target.closest("a");
    if (!link) return;
    event.preventDefault();
    const href = link.getAttribute("href") ?? "#";
    if (!href.startsWith("#")) {
      void useIPC("file").file.openExternal(href).catch(console.error);
      return;
    }
    const target = destinations.get(documentLinkTarget(href) ?? "");
    if (!target) return;
    const page = chrome[target.page - 1];
    window.scrollBy({ top: page.getBoundingClientRect().top + target.y - 16 });
  };
  root.addEventListener("click", follow);
  document.head.append(css);
  return () => {
    root.removeEventListener("click", follow);
    css.remove();
  };
}
