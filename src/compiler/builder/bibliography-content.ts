import { formatBibliography } from "@/utils/citation";

export function cslBibliographyRows(bibliography?: CslBibliography) {
  const rows = document.createElement("template");
  if (!bibliography) return rows.content;
  rows.innerHTML = bibliography.html;
  const entries = rows.content.querySelectorAll(".csl-entry");
  if (entries.length !== bibliography.anchors.length)
    throw Error("HXC CSL bibliography anchors do not match rendered entries");
  entries.forEach((entry, index) => {
    entry.id = bibliography.anchors[index];
    entry.setAttribute("data-hxc-reference-entry", "");
  });
  return rows.content;
}

/** Shared bibliography markup; input resolution belongs to each caller. */
export function bibliographyContent(entries: readonly string[], format = formatBibliography): HTMLElement {
  const root = document.createElement("section");
  const header = document.createElement("h1");
  root.classList.add("content", "static-chapter");
  header.textContent = "DAFTAR PUSTAKA";
  header.style.fontSize = "14pt";
  header.id = "biblio";
  header.style.fontWeight = "700";
  header.style.textAlign = "center";
  header.style.marginBottom = "10pt";
  header.style.marginTop = "10pt";
  root.append(header);
  const wrapper = document.createElement("div");
  wrapper.innerHTML = format(entries);
  root.append(wrapper);
  return root;
}
