import type { CategoryFormat } from ".";
import { CategoryPackageError } from "@/exception/category-package-error";
import { parseItalic } from "@/utils/parse-italic";
import { toBase64 } from "@/utils/is-base-64";
import { keywordLanguage } from "./fields";
import { CategoryStyles } from "./styles";

const tags = new Set([
  "SECTION", "DIV", "H1", "H2", "H3", "H4", "P", "SPAN", "SUP", "SUB", "STRONG",
  "EM", "B", "I", "SMALL", "BR", "DL", "DT", "DD", "OL", "UL", "LI", "TABLE",
  "THEAD", "TBODY", "TR", "TH", "TD", "IMG", "TEMPLATE",
]);
const attributes = new Set([
  "class", "id", "style", "lang", "colspan", "rowspan", "alt", "role",
  "data-static-image", "data-abstract-keywords", "data-hxc-asset", "data-hxc-profile-picture", "data-hxc-slot", "data-hxc-format",
]);

/** Bind a category revision's templates and resources to one document. */
export class CategoryTemplates {
  private readonly urls = new Map<string, string>();
  private profilePictureUrl?: string;
  private citationFormat?: ReturnType<CategoryLegacyCitationRenderer["open"]>;

  constructor(
    readonly format: CategoryFormat,
    private readonly values: Readonly<Record<string, unknown>>,
    private readonly owner: globalThis.Document,
    private readonly citationRenderer?: CategoryLegacyCitationRenderer,
    private readonly fieldDetails: Readonly<Record<string, { value: unknown; source?: string; editableSource?: string; type: CategoryField["type"]; editorType: CategoryField["type"]; format?: CategoryField["format"] }>> = {},
    private readonly editableFields = false,
    private readonly profilePicture?: Blob,
  ) {}

  private scalar(value: unknown): string {
    return typeof value === "string" || typeof value === "number" ? String(value) : "";
  }

  private insertSlot(slot: HTMLElement, content: readonly Node[]) {
    if (slot instanceof HTMLTemplateElement) slot.replaceWith(...content);
    else {
      slot.removeAttribute("data-hxc-slot");
      slot.replaceChildren(...content);
    }
  }

  private italicText(value: string) {
    const owner = this.owner;
    const root = owner.createElement("span");
    for (const item of parseItalic(value)) {
      const span = owner.createElement(item.type === "italic" ? "em" : "span");
      span.textContent = item.text;
      root.append(span);
    }
    return root;
  }

  private binding(key: string, path: string) {
    if (!Object.prototype.hasOwnProperty.call(this.values, key))
      throw new CategoryPackageError(path, `unknown field ${key}`);
    return this.values[key];
  }

  private markField(element: HTMLElement, key: string) {
    const field = this.fieldDetails[key];
    if (!this.editableFields || !field?.editableSource) return;
    element.dataset.hxcField = key;
    element.dataset.hxcSource = field.editableSource;
    element.dataset.hxcType = field.editorType;
    if (field.format) element.dataset.hxcFormat = field.format;
  }

  private asset(path: string) {
    let url = this.urls.get(path);
    if (!url) {
      const type = CategoryStyles.assetType(path);
      if (!type) throw new CategoryPackageError(path, "unsupported asset");
      url = URL.createObjectURL(new Blob([new Uint8Array(this.format.archive.bytes(path))], { type }));
      this.urls.set(path, url);
    }
    return url;
  }

  /** An HTML sharing snapshot must outlive the print window that created it. */
  async embedAssets(scope: "all" | "images" = "all") {
    const { archive } = this.format;
    const embedded = new Map<string, string>();
    for (const path of archive.manifest.assets) {
      const type = CategoryStyles.assetType(path);
      if (!type || (scope === "images" && !type.startsWith("image/"))) continue;
      embedded.set(path, await toBase64(new File([new Uint8Array(archive.bytes(path))], path, { type })));
    }
    this.disposeUrls();
    for (const [path, url] of embedded) this.urls.set(path, url);
  }

  private relative(path: string, target: string) {
    if (!/^(?:\.\/)?[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(target))
      throw new CategoryPackageError(path, `unsupported stylesheet reference ${target}`);
    const resolved = new URL(target, `https://category.invalid/${path}`);
    return resolved.pathname.slice(1);
  }

  private css(path: string, parents = new Set<string>()): string {
    if (parents.has(path)) throw new CategoryPackageError(path, "circular stylesheet import");
    const local = this.format.archive.text(path);
    // Process imports separately so URL rewriting uses each file's original directory.
    const imported: string[] = [];
    const body = local.replace(/@import\s+["']([^"']+)["']\s*;/gi, (_, reference: string) => {
      imported.push(this.css(this.relative(path, reference), new Set([...parents, path])));
      return "";
    });
    if (/@import|@namespace|(?:image-set|src)\s*\(/i.test(body))
      throw new CategoryPackageError(path, "unsupported stylesheet construct");
    return [...imported, this.localStyle(body, path)].join("\n");
  }

  private localStyle(source: string, path: string) {
    return source.replace(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi, (_, reference: string) =>
      `url("${this.asset(this.relative(path, reference))}")`,
    );
  }

  styles(): HTMLStyleElement[] {
    return this.format.print.styles.map((path) => {
      const node = this.owner.createElement("style");
      node.textContent = this.css(path);
      return node;
    });
  }

  citation() {
    const { citation, archive } = this.format;
    if ("locale" in citation) throw new CategoryPackageError(citation.style, "HXC uses the shared CSL processor");
    return this.citationFormat ??= this.legacyCitationRenderer.open(
      archive.text(citation.style),
      archive.text(citation.locales.inline),
      archive.text(citation.locales.bibliography),
    );
  }

  bibliography(entries: readonly string[]) {
    try {
      const citation = this.citation();
      return this.legacyCitationRenderer.bibliography(entries, citation);
    } finally {
      this.citationFormat?.dispose();
      this.citationFormat = undefined;
    }
  }

  private get legacyCitationRenderer() {
    if (!this.citationRenderer)
      throw new CategoryPackageError(this.format.citation.style, "legacy citation renderer is unavailable");
    return this.citationRenderer;
  }

  index(generator: CategoryFormat["print"]["indexes"][number]["generator"], entries: readonly Node[]) {
    const definition = this.format.print.indexes.find((item) => item.generator === generator);
    if (!definition) throw new CategoryPackageError(this.format.archive.manifest.entrypoint, `index ${generator} is unavailable`);
    const { root } = this.render(definition, { entries });
    if (!root.querySelector(`#${CSS.escape(definition.anchor)}`))
      throw new CategoryPackageError(definition.template, `index anchor ${definition.anchor} is unavailable`);
    return root;
  }

  render(template: CategoryTemplate, slots: Readonly<Record<string, readonly Node[]>> = {}) {
    const path = template.cases?.find(({ when }) => this.binding(when.field, template.template) === when.equals)?.template
      ?? template.template;
    const doc = this.owner;
    const source = doc.createElement("template");
    source.innerHTML = this.format.archive.text(path);
    const root = source.content.firstElementChild;
    if (!(root instanceof HTMLElement) || source.content.children.length !== 1)
      throw new CategoryPackageError(path, "template must produce one element");

    for (const element of [root, ...Array.from(root.querySelectorAll("*"))]) {
      if (!tags.has(element.tagName)) throw new CategoryPackageError(path, `unsupported element ${element.tagName}`);
      for (const attribute of element.getAttributeNames())
        if (!attributes.has(attribute)) throw new CategoryPackageError(path, `unsupported attribute ${attribute}`);
      const asset = element.getAttribute("data-hxc-asset");
      if (asset) {
        if (!(element instanceof HTMLImageElement)) throw new CategoryPackageError(path, "asset must be an image");
        element.src = this.asset(asset);
        element.removeAttribute("data-hxc-asset");
      }
      if (element.hasAttribute("data-hxc-profile-picture")) {
        if (!(element instanceof HTMLImageElement))
          throw new CategoryPackageError(path, "profile picture must be an image");
        element.removeAttribute("data-hxc-profile-picture");
        if (!this.profilePicture) {
          element.remove();
          continue;
        }
        this.profilePictureUrl ??= URL.createObjectURL(this.profilePicture);
        element.src = this.profilePictureUrl;
      }
      const inlineCss = element.getAttribute("style");
      if (inlineCss && element instanceof HTMLElement) {
        element.setAttribute("style", this.localStyle(inlineCss, path));
        CategoryStyles.adaptInlineColors(element.style);
      }
    }
    const walk = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    // Keep a stable list before replacing editable placeholders. Replacing the
    // TreeWalker current node detaches it from the root and can stop traversal,
    // leaving later {{field}} values in the rendered template.
    const textNodes: Text[] = [];
    while (walk.nextNode()) textNodes.push(walk.currentNode as Text);
    for (const text of textNodes) {
      const sourceText = text.textContent ?? "";
      if (!sourceText.includes("{{")) continue;
      if (!this.editableFields) {
        text.textContent = sourceText.replace(/\{\{([\w-]+)\}\}/g, (_, key: string) => this.scalar(this.binding(key, path)));
        continue;
      }
      const expression = /\{\{([\w-]+)\}\}/g;
      const fragment = doc.createDocumentFragment();
      let offset = 0;
      for (const match of sourceText.matchAll(expression)) {
        const index = match.index ?? 0;
        fragment.append(doc.createTextNode(sourceText.slice(offset, index)));
        const key = match[1];
        const value = doc.createElement("span");
        value.textContent = this.scalar(this.binding(key, path));
        this.markField(value, key);
        fragment.append(value);
        offset = index + match[0].length;
      }
      fragment.append(doc.createTextNode(sourceText.slice(offset)));
      text.parentNode?.replaceChild(fragment, text);
    }
    const supplied = new Set<string>();
    let content: HTMLElement | undefined;
    for (const element of root.querySelectorAll<HTMLElement>("[data-hxc-slot]")) {
      const key = element.dataset.hxcSlot!;
      const format = element.dataset.hxcFormat;
      element.removeAttribute("data-hxc-format");
      if (key === "content" && !Object.prototype.hasOwnProperty.call(slots, key)) {
        if (content || element instanceof HTMLTemplateElement) throw new CategoryPackageError(path, "invalid chapter slot");
        element.removeAttribute("data-hxc-slot");
        content = element;
      } else if (Object.prototype.hasOwnProperty.call(slots, key)) {
        if (supplied.has(key)) throw new CategoryPackageError(path, `duplicate slot ${key}`);
        supplied.add(key);
        this.insertSlot(element, slots[key]);
      } else {
        const value = this.binding(key, path);
        const nodes = this.fieldNodes(format, value, path);
        if (this.editableFields && this.fieldDetails[key]?.editableSource) {
          if (element instanceof HTMLTemplateElement) {
            // An empty list replaces a template with no nodes. Keep its labelled row editable.
            if (!nodes.length && keywordLanguage(this.fieldDetails[key].editableSource!)) {
              const row = element.closest<HTMLElement>("[data-abstract-keywords]");
              if (row) this.markField(row, key);
            }
            const marked = nodes.map((node) => {
              const target = node instanceof HTMLElement ? node : doc.createElement("span");
              if (target !== node) target.append(node);
              this.markField(target, key);
              return target;
            });
            element.replaceWith(...marked);
          } else {
            element.removeAttribute("data-hxc-slot");
            element.replaceChildren(...nodes);
            this.markField(element, key);
          }
        } else this.insertSlot(element, nodes);
      }
    }
    for (const key of Object.keys(slots))
      if (!supplied.has(key)) throw new CategoryPackageError(path, `missing slot ${key}`);
    if (this.format.presentation) {
      root.setAttribute(CategoryStyles.templateAttribute, this.format.presentation.digest);
      for (const element of [root, ...Array.from(root.querySelectorAll("[id]"))])
        if (element.id) element.setAttribute(CategoryStyles.anchorAttribute, element.id);
    }
    return { root, content };
  }

  private fieldNodes(format: string | undefined, value: unknown, path: string): readonly Node[] {
    const doc = this.owner;
    if (format === "italics") return [this.italicText(this.scalar(value))];
    if (format === "comma-italics" || format === "comma-spans") {
      const list = Array.isArray(value) ? value : [];
      return list.flatMap((entry, index) => {
        const label = this.scalar(entry) + (format === "comma-spans" && index < list.length - 1 ? ", " : "");
        const span = format === "comma-italics" ? this.italicText(label) : doc.createElement("span");
        if (format === "comma-spans") span.textContent = label;
        return format === "comma-italics" && index < list.length - 1
          ? [span, doc.createTextNode(", ")]
          : [span];
      });
    }
    if (format) throw new CategoryPackageError(path, `unknown slot format ${format}`);
    return [doc.createTextNode(this.scalar(value))];
  }

  *frontSections(chapterId?: string, includeHidden = false) {
    for (const section of this.format.print.front) {
      if (chapterId !== undefined && section.content !== chapterId) continue;
      const visible = !section.when || this.binding(section.when.field, section.template) === section.when.equals;
      if (!visible && !includeHidden) continue;
      const { root, content: slot } = this.render(section);
      if (section.content && !slot) throw new CategoryPackageError(section.template, `missing content slot for ${section.id}`);
      yield { id: section.id, chapter: section.content, root, slot };
    }
  }

  front(container: HTMLElement, before: HTMLElement) {
    const slots = new Map<string, HTMLElement>();
    const nodes = new Map<string, HTMLElement>();
    for (const { id, chapter, root, slot } of this.frontSections()) {
      if (chapter && slot) slots.set(chapter, slot);
      nodes.set(id, root);
    }
    const fragment = this.owner.createDocumentFragment();
    fragment.append(...nodes.values());
    container.insertBefore(fragment, before);
    return { slots, nodes, dispose: () => nodes.forEach((node) => node.remove()) };
  }

  dispose() {
    this.citationFormat?.dispose();
    this.citationFormat = undefined;
    this.disposeUrls();
  }

  private disposeUrls() {
    this.urls.forEach((url) => {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    });
    this.urls.clear();
    if (this.profilePictureUrl?.startsWith("blob:")) URL.revokeObjectURL(this.profilePictureUrl);
    this.profilePictureUrl = undefined;
  }
}
