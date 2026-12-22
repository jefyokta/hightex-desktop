"use strict";

const api = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;
const $ = (selector) => document.querySelector(selector);
const canvas = $("#canvas"), scroll = $("main"), picker = $("select");
let state = api?.getState() ?? { section: "", offset: 0, zoom: 0, top: 0, left: 0 };
let complete, visible, pending, revision = 0, generation = 0;
const post = (type, extra = {}) => api?.postMessage({ type, ...extra });

function status(text, kind = "busy") {
  $("#bar").dataset.state = kind;
  $("#status").textContent = text;
}

function remember() {
  state.top = scroll.scrollTop;
  state.left = scroll.scrollLeft;
  api?.setState(state);
}

function fit() {
  if (!visible) return;
  const { width, height } = visible.geometry;
  const scale = state.zoom || Math.max(0.1, (scroll.clientWidth - 32) / width);
  visible.scale = scale;
  visible.frame.style.transform = "scale(" + scale + ")";
  canvas.style.width = width * scale + "px";
  canvas.style.height = height * scale + "px";
  $("#zoom").textContent = Math.round(scale * 100) + "%";
  $("#zoom").title = state.zoom ? "Fit width" : "Fit width · Auto";
}

function go(page) {
  if (!complete || visible !== complete) return;
  const section = complete.data.sections.find(s => page >= s.firstPage && page < s.firstPage + s.pages);
  if (!section) return;
  state.section = section.id;
  state.offset = page - section.firstPage;
  state.left = state.top = 0;
  present(complete);
}

function present(view) {
  const { data, frame, viewport, bank, chrome, contexts, overlays } = view;
  const sections = data.sections;
  const section = sections.find(s => s.id === state.section) ?? sections[0];
  const offset = Math.min(state.offset, section.pages - 1);
  const index = section.firstPage - 1 + offset;
  const position = data.projection.views[index];
  const geometry = data.projection.contexts[position.context];
  const context = contexts[position.context];
  if (view.context) bank.append(view.context);
  if (view.overlay) chrome.append(view.overlay);
  view.context = context;
  view.overlay = overlays[index];
  view.geometry = geometry;
  context.style.top = -(position.page - 1) * geometry.stride + "px";
  viewport.style.width = frame.style.width = geometry.width + "px";
  viewport.style.height = frame.style.height = geometry.height + "px";
  viewport.append(context, view.overlay);
  if (visible && visible !== view) visible.frame.hidden = true;
  frame.hidden = false;
  frame.style.visibility = "visible";
  visible = view;
  if (!data.partial || !complete) {
    state.section = section.id;
    state.offset = offset;
    picker.replaceChildren(...sections.map(s => {
      const label = s.title || s.id.replace(/[-_]+/g, " ");
      return new Option(label[0].toUpperCase() + label.slice(1), s.id);
    }));
    picker.value = section.id;
    post("section", { id: section.id });
  }
  for (const button of document.querySelectorAll("#minus,#plus,#zoom")) button.disabled = false;
  picker.disabled = data.partial;
  $("#page").textContent = data.partial ? "…" : (index + 1) + " / " + data.projection.views.length;
  $("#prev").disabled = data.partial || !index;
  $("#next").disabled = data.partial || index + 1 >= data.projection.views.length;
  view.index = index;
  fit();
  scroll.scrollTo(state.left, state.top);
  remember();
}

// A scriptless, isolated document keeps HXC styles away from the toolbar.
// Only the selected physical page is shown. No Webview pagination occurs.
function mount(data) {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.title = "Rendered document page";
  frame.style.visibility = "hidden";
  canvas.append(frame);
  pending = frame;
  const doc = frame.contentDocument;
  doc.open();
  doc.write('<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; img-src data:; font-src data:; base-uri &apos;none&apos;; form-action &apos;none&apos;"></head><body></body></html>');
  doc.close();
  const parsed = new DOMParser().parseFromString(data.html, "text/html");
  const root = parsed.body.querySelector(".editor-pdf-projection");
  if (!root || root.querySelector("script,iframe,object,embed,link,base,meta,template,form,style"))
    throw Error("Unexpected live preview markup");
  for (const node of root.querySelectorAll("*")) {
    for (const attr of Array.from(node.attributes)) {
      if (/^on|^srcdoc$|^srcset$|^target$|^ping$/i.test(attr.name)) node.removeAttribute(attr.name);
      if (attr.name === "src" && !attr.value.startsWith("data:image/")) node.removeAttribute(attr.name);
      if (attr.localName === "href" && !attr.value.startsWith("#")) node.removeAttribute(attr.name);
    }
    node.removeAttribute("contenteditable");
  }
  doc.documentElement.className = parsed.documentElement.className;
  doc.documentElement.lang = parsed.documentElement.lang;
  for (const style of parsed.head.querySelectorAll("style")) doc.head.append(doc.importNode(style, true));
  const css = doc.createElement("style");
  css.textContent = `
    html,body {overflow:hidden!important}
    [data-context-bank],[data-chrome-bank]{position:absolute;left:-100000px;top:0}
    [data-print-watermark]{top:0;width:100%;height:100%}
  `;
  doc.head.append(css);
  doc.body.replaceChildren(root);
  const bank = root.querySelector("[data-context-bank]"), chrome = root.querySelector("[data-chrome-bank]");
  const viewport = doc.createElement("div");
  viewport.dataset.printViewport = "";
  if (data.watermark?.startsWith("data:image/")) {
    const image = doc.createElement("img");
    image.dataset.printWatermark = "";
    image.src = data.watermark;
    viewport.append(image);
  }
  root.append(viewport);
  const view = { frame, data, bank, chrome, viewport, contexts: [...bank.children], overlays: [...chrome.children] };
  if (!data.sections.length || data.projection.views.length !== view.overlays.length ||
      data.projection.views.some(page => !view.contexts[page.context])) throw Error("Incomplete preview");
  doc.addEventListener("click", event => {
    event.preventDefault();
    const href = event.target.closest("a")?.getAttribute("href");
    if (!href?.startsWith("#")) return;
    const target = data.projection.targets.find(t => t.id === href.slice(1));
    if (target) go(target.page);
  });
  return view;
}

function cancelPending() {
  generation++;
  pending?.remove();
  pending = undefined;
}

function failure(message) {
  cancelPending();
  if (visible && visible !== complete) {
    visible.frame.remove();
    visible = undefined;
    if (complete) present(complete);
  }
  $("#pdf").disabled = true;
  status(complete ? "Error · Last successful preview" : "Preview failed", "error");
  $("pre").textContent = message;
  $("pre").hidden = false;
}

async function render(data, started) {
  if (data.revision < revision || (data.partial && state.section && state.section !== data.sections[0].id)) return;
  revision = data.revision;
  cancelPending();
  const run = generation;
  const view = mount(data);
  const doc = view.frame.contentDocument;
  doc.body.getBoundingClientRect();
  await Promise.all([doc.fonts.ready, ...Array.from(doc.images, image => image.decode().catch(() => {}))]);
  if (generation !== run) return;
  const old = visible;
  present(view);
  pending = undefined;
  if (old && old !== complete) old.frame.remove();
  if (!data.partial) {
    complete?.frame.remove();
    complete = view;
  }
  const elapsed = started ? Date.now() - started : 0;
  status(data.partial ? "Section preview · Updating page numbers…" :
    (initialFrame ? "Saved preview" : "Live") + (elapsed ? " · " + elapsed + " ms" : ""), data.partial ? "busy" : "ready");
  $("pre").hidden = true;
  $("#pdf").disabled = data.partial;
  requestAnimationFrame(() => {
    if (visible === view) post("paint", {
      revision: data.revision, partial: data.partial, elapsed: started ? Date.now() - started : 0,
    });
  });
}

$("main").addEventListener("scroll", remember);
window.addEventListener("resize", fit);
$("#prev").onclick = () => go(visible.index);
$("#next").onclick = () => go(visible.index + 2);
picker.onchange = () => go(complete.data.sections.find(s => s.id === picker.value).firstPage);
$("#minus").onclick = () => { state.zoom = Math.max(.1, visible.scale - .1); fit(); remember(); };
$("#plus").onclick = () => { state.zoom = Math.min(3, visible.scale + .1); fit(); remember(); };
$("#zoom").onclick = () => { state.zoom = 0; fit(); remember(); };
$("#pdf").onclick = () => post("pdf");
$("#refresh").onclick = () => post("refresh");
function receive(message) {
  if (initialFrame || !message || message.revision < revision) return;
  if (message.type === "frame") {
    render(message.frame, message.started).then(() => {
      if (message.followUp && revision === message.revision) receive(message.followUp);
    }).catch(error => {
      if (message.revision !== revision) return;
      failure(error.message);
      post("render-error", { revision, message: error.message });
    });
  }
  if (message.type === "updating") {
    $("pre").hidden = true;
    revision = message.revision;
    cancelPending();
    $("#pdf").disabled = true;
    status("Updating…");
  }
  if (message.type === "error") { revision = message.revision; failure(message.message); }
  if (message.type === "printing") { $("#pdf").disabled = true; status("Generating PDF…"); }
  if (message.type === "pdf") { $("#pdf").disabled = false; status("PDF ready", "ready"); }
  if (message.type === "pdf-error") {
    $("#pdf").disabled = false;
    status(message.message || "PDF generation failed", "error");
  }
}
window.addEventListener("message", event => receive(event.data));
if (initialFrame) render(initialFrame).catch(e => failure(e.message));
else post("ready");
