import { getSchema } from "@tiptap/core";
import type { ScanDiagnostic } from "@hightex/scanner";
import type { Chapter } from "@/editor/chapter";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import { ChapterExtensions } from "@/editor/chapter/chapter-extensions";
import { ReadOnlyChapter } from "@/editor/chapter/read-only-chapter";
import type { ChapterImageResources } from "@/editor/chapter/image-resources";
import type { chapterRenderContext } from "@/editor/chapter/render-context";
import { waitForContentFonts } from "@/document-engine/resources/fonts";
import { t } from "@/utils/lang";
import { sha256Text } from "@/utils/sha256";
import "@/css/editor.css";

/** Inspect actual resource loading through the shared content view, without pagination or storage. */
export async function inspectSubmissionChapterResources(
  section: Pick<Chapter, "getId" | "getChapter" | "getHtmlClass">,
  model: DocumentRenderModel,
  context: ReturnType<typeof chapterRenderContext>,
  images: Pick<ChapterImageResources, "url">,
  signal = new AbortController().signal,
): Promise<ScanDiagnostic[]> {
  signal.throwIfAborted();
  const source = getSchema(
    ChapterExtensions.contentSchema(section.getChapter()),
  ).nodeFromJSON({
    type: "doc",
    content:
      model.chapters.find((chapter) => chapter.id === section.getChapter())
        ?.content ?? [],
  });
  const sourceHash = await sha256Text(JSON.stringify(source.toJSON()));
  signal.throwIfAborted();
  const host = document.createElement("div");
  host.className = `page ${section.getHtmlClass()}`;
  host.dataset.submissionResourceInspection = "";
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  host.style.cssText =
    "position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;contain:layout style";
  document.body.append(host);
  let chapter: ReadOnlyChapter | undefined;
  const findings: ScanDiagnostic[] = [];
  const finding = (kind: "image" | "font", path: number[]): ScanDiagnostic => ({
    code: `resource.${kind}`,
    pluginId: "submission-content",
    severity: "warning",
    chapterId: section.getId(),
    path,
    message: t(`submission_check.resource.${kind}`),
  });
  try {
    chapter = new ReadOnlyChapter(
      host,
      source,
      model,
      context,
      images,
      undefined,
      { sectionId: section.getId(), sourceHash },
    );
    await chapter.waitForImages(signal);
    // Decoder completions may arrive out of order; keep source order in the result.
    for (const issue of [...chapter.issues].sort(
      (left, right) => (left.source?.from ?? 0) - (right.source?.from ?? 0),
    )) {
      // Missing IDs were already reported from source; this stage adds decode failures.
      if (issue.kind !== "image" || !images.url(issue.key) || !issue.source)
        continue;
      const position = source.resolve(issue.source.from);
      findings.push(
        finding(
          "image",
          Array.from({ length: position.depth + 1 }, (_, depth) =>
            position.index(depth),
          ),
        ),
      );
    }
    try {
      await waitForContentFonts(chapter.view.dom, signal);
    } catch {
      signal.throwIfAborted();
      findings.push(finding("font", [0]));
    }
    signal.throwIfAborted();
    return findings;
  } finally {
    chapter?.destroy();
    host.remove();
  }
}
