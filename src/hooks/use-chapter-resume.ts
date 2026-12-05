import { useEffect } from "react";
import type { Chapter } from "@/editor/chapter";
import { chapterReadingPosition } from "@/editor/chapter/reading-position";

/** Only a successfully displayed chapter may replace the document's resume target. */
export function useChapterResume(chapter: Chapter | null, ready: boolean) {
  useEffect(() => {
    if (ready && chapter)
      chapterReadingPosition.remember(
        chapter.document.id,
        chapter.getChapter(),
        chapter.getVersion(),
      );
  }, [chapter, ready]);
}
