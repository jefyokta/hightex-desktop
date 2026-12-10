import { Engine } from "../engine";
import { ImageQueue } from "../queues/image-queue";
import { sanitizeCvHtml } from "@/utils/sanitize-cv-html";

export class CVPageBuilder {
  static async create(engine: Engine) {
    const profile = engine.config.profile;
    if (!profile) throw new Error("Document profile is not loaded");
    const profilePicture = profile.picture;
    const image = profilePicture ? this.picture(profilePicture) : undefined;
    const category = engine.config.category;
    if (category) {
      const template = category.format.print.afterPagination[0];
      const content = document.createElement("template");
      content.innerHTML = sanitizeCvHtml(profile.cv);
      const { root } = category.render(template, {
        profileCv: Array.from(content.content.childNodes),
        profilePicture: image ? [image] : [],
      });
      engine.config.paged?.renderTo?.append(root);
      return root;
    }

    const page = document.createElement("div");

    Object.assign(page.style, {
      height: engine.isInFrame() ? "297mm" : "auto",
      breakBefore: "page",
      maxWidth: "210mm",
      padding: "3cm",
      fontFamily: "'Times New Roman', serif",
      textAlign: "justify",
      fontSize: "12pt",
      backgroundColor: "white",
      // border:"1px solid black",
      lineHeight: "24px",
    } satisfies Partial<CSSStyleDeclaration>);

    const heading = document.createElement("h1");
    // heading.classList.add("chapter");
    heading.textContent = "DAFTAR RIWAYAT HIDUP";

    Object.assign(heading.style, {
      fontSize: "14pt",
      fontWeight: "700",
      textAlign: "center",
      marginTop: "10pt",
      marginBottom: "10pt",
    } satisfies Partial<CSSStyleDeclaration>);

    page.appendChild(heading);

    const imageWrapper = document.createElement("div");

    Object.assign(imageWrapper.style, {
      float: "left",
      width: "3cm",
      height: "4cm",
      marginRight: "10pt",
      marginBottom: "5pt",
    } satisfies Partial<CSSStyleDeclaration>);

    if (image) imageWrapper.appendChild(image);

    page.appendChild(imageWrapper);

    const contentEl = document.createElement("div");
    contentEl.innerHTML = sanitizeCvHtml(profile.cv);

    page.appendChild(contentEl);
    if (engine.config.paged?.renderTo) {
      engine.config.paged.renderTo.appendChild(page);
    }
    return page;
  }

  private static picture(picture: Blob) {
    const url = URL.createObjectURL(picture);
    ImageQueue.objectUrls.push(url);
    const image = document.createElement("img");
    image.src = url;
    image.alt = "Profile";
    Object.assign(image.style, {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      display: "block",
    } satisfies Partial<CSSStyleDeclaration>);
    return image;
  }
}
