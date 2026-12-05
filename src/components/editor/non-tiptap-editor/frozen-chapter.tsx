import { AbbrevationList } from "./abbreviation-list";
import { useChapterStore } from "@/hooks/use-chapter";
import { Cv } from "./cv";
import { useRef, useState } from "react";
import { useChapterScroll } from "@/hooks/use-chapter-scroll";
import { useChapterResume } from "@/hooks/use-chapter-resume";

export const FrozenChapter = () => {
  const { chapter } = useChapterStore();
  const [ready, setReady] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  useChapterScroll(chapter?.getId(), ready, contentRef);
  useChapterResume(chapter, ready);

  return (
    <div ref={contentRef}>
      {chapter?.getChapter() == "abbrevation" ? (
        <AbbrevationList onReady={setReady} />
      ) : (
        <Cv onReady={setReady} />
      )}
    </div>
  );
};
