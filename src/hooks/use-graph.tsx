import React, {
  createContext,
  PropsWithChildren,
  useContext,
  useEffect,
  useState,
} from "react";

import { editorNotifications } from "@/editor/notifications";
import { useChapterStore } from "@/hooks/use-chapter";

type Graph = Pick<ChapterGraphData, "headings" | "images" | "tables">;

const emptyGraph: Graph = {
  headings: [],
  images: [],
  tables: [],
};

const GraphContext = createContext<Graph>(emptyGraph);

export const GraphContextProvider: React.FC<PropsWithChildren> = ({
  children,
}) => {
  const [graph, setGraph] = useState<Graph>(emptyGraph);

  const chapter = useChapterStore(state => state.chapter);
  useEffect(() => {
    setGraph(emptyGraph);
    if (!chapter) return;
    const chapterId = chapter.getId();
    let revision = 0;
    const refresh = async () => {
      const request = ++revision;
      const data = await chapter.document.storage.chapters.graph(chapterId);
      if (request !== revision) return;
      setGraph(data ? {
        headings: (data.headings ?? []).map(item => ({ ...item, chapterId })),
        images: (data.images ?? []).map(item => ({ ...item, chapterId })),
        tables: (data.tables ?? []).map(item => ({ ...item, chapterId })),
      } : emptyGraph);
    };
    void refresh();
    const off = editorNotifications.on("chapter:update", ({ chapter: updated }) => {
      if (updated === chapter) void refresh();
    });
    return () => {
      revision++;
      off();
    };
  }, [chapter]);

  return (
    <GraphContext.Provider value={graph}>{children}</GraphContext.Provider>
  );
};

export const useGraph = () => useContext(GraphContext);
