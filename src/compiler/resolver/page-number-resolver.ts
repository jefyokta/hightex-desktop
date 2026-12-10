import { Counter } from "tjsn-parser";
import { AppendixPageLabels } from "@/document-engine/appendix-page-labels";

export class PageNumberResolver {
  private counter = 1;

  resolve(appendix?: AppendixPagePolicy) {
    this.resolvePageContent();
    // this.resolvePageIntro()
    this.resolvePageAttachment(appendix);
  }

  resolvePageContent() {
    const pages = Array.from(
      document.querySelectorAll(".pagedjs_page:has(.content)"),
    );

    for (const page of pages) {
      const pageNumWrapper = page.querySelector(
        ".hasContent .pagedjs_margin-content",
      );
      if (!pageNumWrapper) {
        continue;
      }
      pageNumWrapper.textContent = (this.counter++).toString();
    }
  }
  // resolvePageIntro(){
  //    const pages=Array.from(document.querySelectorAll(".pagedjs_page:has(.introduction)"))

  //     for (const page of pages) {
  //         const pageNumWrapper =page.querySelector(".hasContent .pagedjs_margin-content")
  //         if (!pageNumWrapper) {
  //             continue;
  //         }

  //         pageNumWrapper.textContent = Counter.getAlpha(this.counterIntro++)

  //     }

  // }
  resolvePageAttachment(policy?: AppendixPagePolicy) {
    const pages = Array.from(
      document.querySelectorAll<HTMLElement>(".pagedjs_page:has(.attachment)"),
    );

    let pageNum = 0;
    let chapterNum = 0;
    const configured = policy && new AppendixPageLabels(policy, this.counter - 1);

    for (const page of pages) {
      if (configured) {
        const headings = Array.from(page.querySelectorAll(".attachment h1[id]"), (heading) => heading.id);
        const { label, footer } = configured.next(headings);
        page.dataset.hxcPageLabel = label;
        const number = page.querySelector(".hasContent .pagedjs_margin-content");
        if (number) number.textContent = footer;
        continue;
      }
      if (page.querySelector("h1")) {
        chapterNum++;
        pageNum = 0;
      }

      pageNum++;

      const pageNumWrapper = page.querySelector(
        ".hasContent .pagedjs_margin-content",
      );
      if (!pageNumWrapper) {
        continue;
      }

      pageNumWrapper.textContent = `${Counter.getAlpha(chapterNum)} - ${pageNum}`;
    }
  }
}
