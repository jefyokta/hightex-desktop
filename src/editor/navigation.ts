import type { Editor } from "@tiptap/core";

export { trackChapterScroll } from "./chapter/scroll-position";
export { chapterReadingPosition } from "./chapter/reading-position";

export const editorViewport = {
  scrollTo(id: string) {
    const parent = document.getElementById("main-scroll");
    const el = document.getElementById(id);
    if (!el || !parent) {
      return;
    }

    const rect = el.getBoundingClientRect();
    const parentRect = parent.getBoundingClientRect();

    parent.scrollTo({
      top: rect.top - parentRect.top + parent.scrollTop - 70,
      behavior: "smooth",
    });
  },
};

export const HEADING_PATH_PREFIX = "outline:heading:";

/** Unvisited source headings may not have an authored ID until editor hydration. */
export const headingNavigationTarget = (heading: HeadingGraph): string =>
  heading.id || HEADING_PATH_PREFIX + JSON.stringify(heading.path);

/** Resolve the recorded source path against hydrated content, without writing IDs. */
export function scrollToHeadingPath(editor: Editor, target: string): void {
  const path: number[] = JSON.parse(target.slice(HEADING_PATH_PREFIX.length));
  let node = editor.state.doc;
  for (const index of path) {
    if (index < 0 || index >= node.childCount) return;
    node = node.child(index);
  }
  if (node.type.name === "heading" && node.attrs.id)
    editorViewport.scrollTo(node.attrs.id);
}
