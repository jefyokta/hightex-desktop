import { parse } from "postcss";
import selectors from "postcss-selector-parser";
import type { CategoryArchive } from "./archive";
import type { CategoryPresentation } from "./presentation";
import { CategoryPackageError } from "@/exception/category-package-error";

const assetURL = /\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)'"]+))\s*\)/gi;

const styles = new WeakMap<Document, Map<string, { element: HTMLStyleElement; users: number }>>();

export class CategoryStyles {
  static readonly paperAttribute = "data-hxc-paper";
  static readonly templateAttribute = "data-hxc-template";
  static readonly styleAttribute = "data-hxc-styles";
  static readonly anchorAttribute = "data-hxc-anchor";

  /** Neutral paper and ink follow the live reading palette. Keep print fallbacks
   * and authored accent colours, images and code highlighting intact. */
  private static readingColor(property: string, value: string) {
    // Inline styles are serialized by Chromium as rgb(), even for #111 and #fff.
    const color = value.trim().toLowerCase().replace(/,\s*/g, " ");
    if (property === "background" || property === "background-color") {
      if (["white", "#fff", "#ffffff", "rgb(255 255 255)"].includes(color))
        return `var(--editor-paper, ${value})`;
    } else if (property === "color" || /^border(?:-(?:top|right|bottom|left))?-color$/.test(property)) {
      if (["black", "#000", "#000000", "#111", "#111111", "rgb(0 0 0)", "rgb(17 17 17)"].includes(color))
        return `var(--editor-ink, ${value})`;
    }
    return value;
  }

  static adaptInlineColors(style: CSSStyleDeclaration) {
    for (const property of ["color", "background-color", "border-top-color", "border-right-color",
      "border-bottom-color", "border-left-color"]) {
      const value = style.getPropertyValue(property);
      if (!value) continue;
      const adapted = this.readingColor(property, value);
      if (value !== adapted) style.setProperty(property, adapted, style.getPropertyPriority(property));
    }
  }

  static assetType(path: string) {
    const types: Record<string, string> = {
      png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
      webp: "image/webp", woff: "font/woff", woff2: "font/woff2",
      ttf: "font/ttf", otf: "font/otf",
    };
    return types[path.split(".").pop()?.toLowerCase() ?? ""];
  }

  private static assetData(pkg: CategoryArchive, path: string, kind: "image" | "font") {
    const type = this.assetType(path);
    if (!type?.startsWith(`${kind}/`))
      throw new CategoryPackageError(path, `expected a supported ${kind} asset`);
    const bytes = pkg.bytes(path);
    let data = "";
    for (let offset = 0; offset < bytes.length; offset += 8192)
      data += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
    return `data:${type};base64,${btoa(data)}`;
  }

  private static scopedCSS(pkg: CategoryArchive, path: string) {
    try {
      const source = pkg.text(path);
      if (source.includes("<") || source.includes("\\"))
        throw Error("HTML delimiters and CSS escapes are unsupported");
      const sheet = parse(source, { from: path, map: false });
      sheet.walkAtRules((rule) => {
        throw Error(`@${rule.name} belongs outside scoped CSS`);
      });
      sheet.walkRules((rule) => {
        if (rule.parent?.type !== "root")
          throw Error("Nested rules must be written as ordinary selectors");
        // A fragment can drop a duplicate DOM id and still retain its styling.
        rule.selector = selectors((root) => {
          root.walkIds((node) => {
            const attribute = selectors.attribute({
              attribute: this.anchorAttribute, operator: "=", quoteMark: '"', value: node.value, raws: {},
            });
            const match = selectors.pseudo({
              value: ":is",
              nodes: [
                selectors.selector({ value: "", nodes: [node.clone()] }),
                selectors.selector({ value: "", nodes: [attribute] }),
              ],
            });
            node.replaceWith(match);
          });
        }).processSync(rule.selector);
      });
      sheet.walkDecls((declaration) => {
        if (declaration.parent?.type !== "rule" ||
            /\b(?:src|image|(?:-webkit-)?image-set|paint)\(/i.test(declaration.value) ||
            ["behavior", "-moz-binding"].includes(declaration.prop.toLowerCase()))
          throw Error(`Unsupported value for ${declaration.prop}`);
        declaration.value = this.readingColor(declaration.prop.toLowerCase(), declaration.value);
        // Match URLs before serialization and use the referring file's directory.
        const stripped = declaration.value.replace(assetURL, "");
        if (/\burl\(/i.test(stripped)) throw Error("Unrecognized CSS url()");
        declaration.value = declaration.value.replace(assetURL, (_, quoted, single, bare) => {
          const target = quoted ?? single ?? bare;
          if (!/^(?:(?:\.{1,2}\/)*)(?:[a-zA-Z0-9][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(target))
            throw Error(`Expected a package-relative image path in url(): ${target}`);
          const file = new URL(target, `https://category.invalid/${path}`).pathname.slice(1);
          return `url("${this.assetData(pkg, file, "image")}")`;
        });
      });
      return sheet.toString();
    } catch (cause) {
      if (cause instanceof CategoryPackageError) throw cause;
      throw new CategoryPackageError(path, cause instanceof Error ? cause.message : String(cause), cause);
    }
  }

  /** Compile a revision's CSS and typed fonts into a portable stylesheet. */
  static compile(pkg: CategoryArchive, path: string, { digest, definition }: CategoryPresentation) {
    const paper = `[${this.paperAttribute}="${digest}"]`;
    const template = `[${this.templateAttribute}="${digest}"]`;
    const css: string[] = [], variables = new Map<string, string>(), faces = new Set<string>();
    for (const face of definition.fonts ?? []) {
      const key = `${face.name}:${face.weight}:${face.style}`;
      if (faces.has(key)) throw new CategoryPackageError(path, `duplicate font face ${key}`);
      faces.add(key);
      const name = `hxc-${digest}-${face.name}`;
      variables.set(face.name, name);
      css.push(`@font-face{font-family:"${name}";src:url("${this.assetData(pkg, face.file, "font")}");font-weight:${face.weight};font-style:${face.style}}`);
    }
    const { font, sizePt, lineHeight } = definition.body ?? {};
    if (font && !variables.has(font)) throw new CategoryPackageError(path, `unknown body font ${font}`);
    if (variables.size)
      css.push(`${paper},${template}{${Array.from(variables, ([key, name]) => `--hxc-font-${key}:"${name}";`).join("")}}`);
    const typography = [
      ...(font ? [`font-family:var(--hxc-font-${font}),serif`] : []),
      ...(sizePt ? [`font-size:${sizePt}pt`] : []),
      ...(lineHeight ? [`line-height:${lineHeight}`] : []),
    ];
    if (typography.length) css.push(`.page${paper}{${typography.join(";")}}`);
    if (definition.documentStyles?.length) {
      const source = definition.documentStyles.map((path) => this.scopedCSS(pkg, path)).join("\n");
      css.push(`@scope (${paper} .tiptap, ${template}) {\n${source}\n}`);
    }
    if (definition.templateStyles?.length) {
      const source = definition.templateStyles.map((path) => this.scopedCSS(pkg, path)).join("\n");
      css.push(`@scope (${template}) to ([data-section-composition-body]) {\n${source}\n}`);
    }
    return css.join("\n");
  }

  static mount(owner: Document, presentation?: CategoryPresentation) {
    if (!presentation?.css) return;
    let sheets = styles.get(owner);
    if (!sheets) styles.set(owner, sheets = new Map());
    const { digest, css } = presentation;
    let sheet = sheets.get(digest);
    if (!sheet) {
      const element = owner.createElement("style");
      element.setAttribute(this.styleAttribute, digest);
      element.textContent = css;
      owner.head.append(element);
      sheets.set(digest, sheet = { element, users: 0 });
    }
    sheet.users++;
    return () => {
      if (--sheet.users) return;
      sheet.element.remove();
      sheets.delete(digest);
    };
  }
}
