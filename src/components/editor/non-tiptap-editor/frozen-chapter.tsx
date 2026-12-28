import { AbbrevationList } from "./abbreviation-list";
import type { Chapter } from "@/editor/chapter";
import { Cv } from "./cv";
import { useRef, useState } from "react";
import { useChapterScroll } from "@/hooks/use-chapter-scroll";
import { useChapterResume } from "@/hooks/use-chapter-resume";
import { CategoryEditorNavigation } from "@/editor/document/category-navigation";
import { CategorySheet } from "./category-sheet";

export const FrozenChapter = ({ chapter }: { chapter: Chapter }) => {
  const section = CategoryEditorNavigation.sheetId(chapter);
  if (section) return <CategorySheet chapter={chapter} section={section} />;
  return <FrozenContent chapter={chapter} />;
};

function FrozenContent({ chapter }: { chapter: Chapter }) {
  const [ready, setReady] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  useChapterScroll(chapter?.getId(), ready, contentRef);
  useChapterResume(chapter, ready);

  return (
    <div ref={contentRef}>
      {chapter?.getChapter() == "abbrevation" ? (
        <AbbrevationList owner={chapter.document} onReady={setReady} />
      ) : (
        <Cv onReady={setReady} />
      )}
    </div>
  );
}
