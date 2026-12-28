import { useReviewPresentation } from "@/editor/review-state";
import { useAppLanguage } from "@/hooks/use-app-language";
import { editFormula } from "./request";
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { useEffect, useState } from "react";
import { editorNotifications } from "@/editor/notifications";
import { Document } from "@/editor/document";
import { getEditorChapter } from "@/editor/event";
import { t } from "@/utils/lang";
import { mathPresentation, MathBlockPresentation } from "./presentation";
import { paginationReport } from "@/editor/pagination/report-error";

export const MathBlockComponent = ({
  node,
  getPos,
  editor,
}: NodeViewProps) => {
  useAppLanguage();
  const preview = useReviewPresentation(editor);
  const latex = String(node.attrs.latex ?? "");
  const open = () => {
    const pos = getPos();
    if (pos !== undefined) editFormula(editor, { mode: "block", latex, pos });
  };

  const [number, setNumber] = useState<number | null>(null);

  const content = mathPresentation(latex, true);

  useEffect(() => {
    const equationId: string | null = node.attrs.id;
    const document = getEditorChapter(editor)?.document ?? Document.instance;
    let active = true;
    let revision = 0;
    setNumber(null);

    const updateNumber = async () => {
      if (!equationId || !document) return;
      const request = ++revision;
      try {
        const equations = await document.getEquations();
        if (!active || request !== revision) return;
        const graph = equations.find((equation) => equation.id === equationId);
        setNumber(graph?.pos ?? null);
      } catch (error) {
        if (active && request === revision) {
          const report = paginationReport(error, "Memuat nomor persamaan");
          if (report) throw report;
        }
      }
    };

    const offChapter = editorNotifications.on("chapter:update", ({ chapter }) => {
      if (chapter.document === document) void updateNumber();
    });
    void updateNumber();
    return () => {
      active = false;
      offChapter();
    };
  }, [editor, node.attrs.id]);
  return (
    <NodeViewWrapper
      contentEditable={false}
      id={node.attrs.id}
      data-latex={latex}
    >
      <MathBlockPresentation
        html={content.html}
        number={preview ? preview.context.equations.find(e => e.id === node.attrs.id)?.pos : number}
        role="button"
        tabIndex={0}
        aria-label={t("writing.mathTitle")}
        onClick={open}
        onKeyDown={event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
      />
    </NodeViewWrapper>
  );
};
