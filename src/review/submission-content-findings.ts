import type { JSONContent } from "@tiptap/core";
import type { ScanDiagnostic } from "@hightex/scanner";
import type { SnapshotReadModel } from "./snapshot-reader";
import { Document } from "@/editor/document";
import { documentSnapshotModel } from "@/editor/document/snapshot-model";
import { chapterRenderContext } from "@/editor/chapter/render-context";
import { chapterVariables } from "@/editor/chapter/variables";
import { ChapterImageResources } from "@/editor/chapter/image-resources";
import { resolveCitation } from "@/editor/extensions/citation/resolve";
import { isReferenceKind } from "@/editor/extensions/ref/label";
import { mathPresentation } from "@/editor/extensions/math/presentation";
import { submissionDocumentProblems } from "../../shared/submission-document";
import { t } from "@/utils/lang";
import {
  documentLinkHref,
  documentLinkTarget,
} from "../../shared/document-link";

/** Report recoverable content using the editor's resource/label resolvers, without rendering pages. */
export async function submissionContentFindings(
  snapshot: SnapshotReadModel,
  category: Category,
  options: { signal?: AbortSignal; verifyRendered?: boolean } = {},
): Promise<ScanDiagnostic[]> {
  options.signal?.throwIfAborted();
  const document = Document.fromSnapshot(snapshot.document, category);
  const model = documentSnapshotModel(document, await snapshot.renderModel());
  const context = chapterRenderContext(model),
    variables = chapterVariables(model),
    images = new ChapterImageResources(model.images);
  const findings: ScanDiagnostic[] = [];
  const chapters = new Map(
    snapshot.chapters.map((chapter) => [chapter.id, chapter]),
  );
  try {
    const inspect = options.verifyRendered
      ? (await import("./submission-resource-inspection"))
          .inspectSubmissionChapterResources
      : undefined;
    for (const section of document.chapters.filter(
      (chapter) => !chapter.frozen,
    )) {
      options.signal?.throwIfAborted();
      const chapter = chapters.get(section.getChapter());
      if (
        category.chapters.some(
          (item) => item.chapter === section.getChapter(),
        ) &&
        submissionDocumentProblems({
          title: "checked",
          profile: { name: "checked", nim: "checked" },
          chapters: [{ content: chapter?.content ?? [] }],
        }).includes("content")
      )
        findings.push({
          code: "section.empty",
          pluginId: "submission-content",
          severity: "warning",
          chapterId: section.getId(),
          path: [0],
          message: t("submission_check.section_empty", {
            title: section.title,
          }),
        });
      const visit = (node: JSONContent, path: number[]) => {
        const attrs = node.attrs ?? {};
        let kind:
          | "image"
          | "citation"
          | "reference"
          | "variable"
          | "math"
          | undefined;
        if (node.type === "image" && !images.url(String(attrs.src ?? "")))
          kind = "image";
        if (node.type === "cite")
          try {
            resolveCitation(
              attrs,
              Object.entries(model.references).map(([key, bib]) => ({
                key,
                bib,
              })),
            );
          } catch {
            kind = "citation";
          }
        if (node.type === "refComponent") {
          const type = String(attrs.ref ?? "imageFigure"),
            target = String(attrs.link ?? "");
          if (
            !isReferenceKind(type) ||
            !context.referenceLabels[type].has(target)
          )
            kind = "reference";
        }
        if (
          node.type === "variable" &&
          !variables.has(String(attrs.name ?? ""))
        )
          kind = "variable";
        if (
          ["blockMath", "mathInline"].includes(node.type ?? "") &&
          mathPresentation(String(attrs.latex ?? ""), node.type === "blockMath")
            .invalid
        )
          kind = "math";
        if (kind)
          findings.push({
            code: `resource.${kind}`,
            pluginId: "submission-content",
            severity: "warning",
            chapterId: section.getId(),
            path,
            ...(typeof attrs.id === "string" && attrs.id
              ? { nodeId: attrs.id }
              : {}),
            message: t(`submission_check.resource.${kind}`),
          });
        for (const mark of node.marks ?? [])
          if (mark.type === "link") {
            const href =
              typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
            const normalized = documentLinkHref(href),
              target = documentLinkTarget(normalized);
            if (
              (normalized === "#" && href.trim() !== "#") ||
              (target && !context.referenceTargets.has(target))
            )
              findings.push({
                code: "resource.link",
                pluginId: "submission-content",
                severity: "warning",
                chapterId: section.getId(),
                path,
                message: t("submission_check.resource.link"),
              });
          }
        node.content?.forEach((child, index) => visit(child, [...path, index]));
      };
      section
        .sourceContent([...(chapter?.content ?? [])])
        .forEach((node, index) => visit(node, [index]));
      if (inspect && chapter?.content.length)
        findings.push(
          ...(await inspect(section, model, context, images, options.signal)),
        );
    }
    options.signal?.throwIfAborted();
    return findings;
  } finally {
    images.dispose();
  }
}
