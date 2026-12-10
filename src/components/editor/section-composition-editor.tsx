import { useIPC } from "@/hooks/use-ipc";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Editor } from "@tiptap/core";
import { liveQuery } from "dexie";
import type { Chapter } from "@/editor/chapter/chapter";
import { Storage } from "@/editor/storage";
import { Document as DocumentContext } from "@/editor/document";
import { DocumentCategoryFormat } from "@/editor/storage/document-category-format";
import { SectionComposition } from "@/document-engine/composition/section-composition";
import { hxcAppendixComposition, hxcChapterComposition } from "@/document-engine/adapters/hxc-front-matter";
import {
  chapterCompositionDefinition,
  hasChapterComposition,
} from "@/document-engine/adapters/editor-composition";
import {
  invalidateWorkspaceAuthorProfile,
  resolveWorkspaceDocumentProfile,
} from "@/utils/document-profile";
import type { SectionCompositionDefinition } from "../../../shared/section-layout";
import { sameSectionComposition } from "../../../shared/section-layout";
import "@/css/document-template.css";
import { KeywordEditor } from "./keyword-editor";
import { t } from "@/utils/lang";
import { useAppLanguage } from "@/hooks/use-app-language";

/** Mount only generated presentation around the existing EditorContent; never replace its state. */
export function SectionCompositionEditor({
  chapter,
  editor,
  enabled,
  children,
}: {
  chapter: Chapter;
  editor: Editor | null;
  enabled: boolean;
  children: ReactNode;
}) {
  useAppLanguage();
  const host = useRef<HTMLDivElement>(null),
    body = useRef<HTMLDivElement>(null);
  const [definition, setDefinition] = useState<SectionCompositionDefinition>();
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [keywordAnchor, setKeywordAnchor] = useState<HTMLElement>();
  useEffect(() => {
    setDefinition(undefined);
    setError("");
    setPending(true);
    if (!enabled || !editor) return;
    const key = chapter.getChapter();
    let alive = true,
      generation = 0;
    const refresh = async (input?: HighTexDocument) => {
      const current = ++generation;
      try {
        const data =
          input ??
          (await Storage.instance.getDocument(chapter.getDocumentId()));
        if (!data) throw Error("Section source is unavailable");
        const [profile, format] = await Promise.all([
          resolveWorkspaceDocumentProfile(data),
          DocumentCategoryFormat.readCustom(data, chapter.document.categoryFormat),
        ]);
        let next: SectionCompositionDefinition | undefined;
        if (format) {
          const presentation = format.templates({
            document: { ...data, profile },
            profile,
            print: { inFrame: false },
          }, document);
          try {
            await presentation.embedAssets("images");
            for (const { root, slot } of presentation.frontSections(key)) {
              if (slot) next = hxcChapterComposition(root, slot);
              break;
            }
            next ??= hxcAppendixComposition(presentation, key);
          } finally {
            presentation.dispose();
          }
        } else if (hasChapterComposition(key)) {
          const category = await DocumentContext.resolveCategory(data.category, data);
          const source = editor.state.doc.firstChild;
          next = chapterCompositionDefinition(
            { ...data, profile },
            category,
            key,
            source?.type.name === "heading" && source.attrs.level === 1,
          );
        }
        if (!alive || current !== generation || editor.isDestroyed) return;
        setDefinition((previous) =>
          sameSectionComposition(previous, next) ? previous : next,
        );
        setError("");
      } catch (cause) {
        if (alive && current === generation)
          setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (alive && current === generation) setPending(false);
      }
    };
    const subscription = liveQuery(() =>
      Storage.instance.getDocument(chapter.getDocumentId()),
    ).subscribe({
      next: (data) => {
        void refresh(data);
      },
      error: (cause) => {
        if (alive) setError(String(cause));
      },
    });
    const identityChanged = () => {
      invalidateWorkspaceAuthorProfile();
      void refresh();
    };
    const offProfile = useIPC("profile").profile?.onChange?.(identityChanged),
      offSession = useIPC("session").session?.onChange?.(identityChanged);
    const offCategories = useIPC("hightex").hightex.onCategoriesChanged?.(
      () => {
        void refresh();
      },
    );
    return () => {
      alive = false;
      generation++;
      subscription.unsubscribe();
      offProfile?.();
      offSession?.();
      offCategories?.();
    };
  }, [chapter, editor, enabled]);

  useLayoutEffect(() => {
    if (!host.current || !body.current || !editor || editor.isDestroyed) return;
    let shell: SectionComposition | undefined;
    try {
      if (enabled && definition && !error) {
        shell = new SectionComposition(document, definition);
        shell.body.append(body.current);
        host.current.append(shell.element);
        const keywords = shell.element.querySelector<HTMLElement>(
          "[data-abstract-keywords]",
        );
        if (keywords && !chapter.frozen) {
          keywords.classList.add("abstract-keyword-trigger");
          keywords.setAttribute("role", "button");
          keywords.setAttribute("tabindex", "0");
          keywords.setAttribute("aria-label", t("editor.keywords.edit"));
          keywords.title = t("editor.keywords.edit");
          keywords.onclick = () => setKeywordAnchor(keywords);
          keywords.onkeydown = (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setKeywordAnchor(keywords);
            }
          };
        }
      }
      editor.view.dom.dispatchEvent(new Event("section-composition-change"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
    return () => {
      if (host.current && body.current) host.current.prepend(body.current);
      shell?.element.remove();
      setKeywordAnchor(undefined);
    };
  }, [definition, enabled, editor, error, pending]);

  return (
    <div
      ref={host}
      data-section-composition-pending={
        enabled && pending && !error ? "true" : undefined
      }
      data-section-composition-error={error || undefined}
    >
      {error && (
        <p role="alert" data-editor-ui>
          {error}
        </p>
      )}
      <div ref={body}>{children}</div>
      {keywordAnchor && (
        <KeywordEditor
          documentId={chapter.getDocumentId()}
          language={
            chapter.getChapter() === "abstract-en" ? "english" : "indonesian"
          }
          anchor={keywordAnchor}
          onClose={() => setKeywordAnchor(undefined)}
        />
      )}
    </div>
  );
}
