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
import { Manager } from "@/editor/manager";
import { documentDrafts, previewDocumentDraft } from "@/editor/document-drafts";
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
import {
  DocumentFieldEditor,
  isEditableHxcSource,
  type EditableDocumentField,
} from "./non-tiptap-editor/hxc-field-editor";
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
  const refreshComposition = useRef<(() => void) | undefined>(undefined);
  const [definition, setDefinition] = useState<SectionCompositionDefinition>();
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [keywordAnchor, setKeywordAnchor] = useState<HTMLElement>();
  const [editingField, setEditingField] = useState<EditableDocumentField>();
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
        const stored =
          input ??
          (await Storage.instance.getDocument(chapter.getDocumentId()));
        if (!stored) throw Error("Section source is unavailable");
        const draft = documentDrafts.get(chapter.getDocumentId());
        const data = draft
          ? previewDocumentDraft(stored, draft.document, draft.original, {
              keywords: true,
            })
          : stored;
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
          }, document, undefined, { editableFields: true });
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
        if (next) {
          const template = document.createElement("template");
          template.innerHTML = next.html;
          const root = template.content.firstElementChild;
          if (!(root instanceof HTMLElement))
            throw Error("Missing section composition root");
          root.dataset.hxcEditorDocument = chapter.getDocumentId();
          root.dataset.hxcEditorChapter = key;
          next = { ...next, html: root.outerHTML };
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
    refreshComposition.current = () => { void refresh(); };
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
    const offDraft = Manager.app.on(
      "document:draft-changed",
      ({ documentId }) => {
        if (documentId === chapter.getDocumentId()) void refresh();
      },
    );
    const offCategories = useIPC("hightex").hightex.onCategoriesChanged?.(
      () => {
        void refresh();
      },
    );
    return () => {
      alive = false;
      generation++;
      refreshComposition.current = undefined;
      subscription.unsubscribe();
      offProfile?.();
      offSession?.();
      offDraft();
      offCategories?.();
    };
  }, [chapter, editor, enabled]);

  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const openField = (event: Event) => {
      const target = event.target instanceof Element
        ? event.target
        : event.target instanceof Node
          ? event.target.parentElement
          : null;
      const field = target?.closest<HTMLElement>(
        "[data-hxc-field][data-hxc-source]",
      );
      const composition = field?.closest<HTMLElement>(
        "[data-hxc-editor-document][data-hxc-editor-chapter]",
      );
      const source = field?.dataset.hxcSource;
      if (
        !field ||
        !composition ||
        composition.dataset.hxcEditorDocument !== chapter.getDocumentId() ||
        composition.dataset.hxcEditorChapter !== chapter.getChapter() ||
        chapter.getVersion() ||
        !source ||
        !isEditableHxcSource(source)
      ) return;
      event.preventDefault();
      setEditingField({
        anchor: field,
        key: field.dataset.hxcField!,
        source,
        type: field.dataset.hxcType as CategoryField["type"],
      });
    };
    const openFieldWithKeyboard = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") openField(event);
    };
    document.addEventListener("click", openField, true);
    document.addEventListener("keydown", openFieldWithKeyboard, true);
    return () => {
      document.removeEventListener("click", openField, true);
      document.removeEventListener("keydown", openFieldWithKeyboard, true);
    };
  }, [chapter]);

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
        shell.element
          .querySelectorAll<HTMLElement>("[data-hxc-field][data-hxc-source]")
          .forEach((field) => {
            const source = field.dataset.hxcSource ?? "";
            if (chapter.getVersion() || !isEditableHxcSource(source)) return;
            field.tabIndex = 0;
            field.setAttribute("role", "button");
            field.setAttribute("aria-haspopup", "dialog");
            field.title = source;
            field.classList.add(
              "cursor-pointer",
              "rounded-sm",
              "focus-visible:outline",
              "focus-visible:outline-2",
              "focus-visible:outline-primary",
            );
          });
      }
      editor.view.dom.dispatchEvent(new Event("section-composition-change"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
    return () => {
      if (host.current && body.current) host.current.prepend(body.current);
      shell?.element.remove();
      setKeywordAnchor(undefined);
      setEditingField(undefined);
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
      {editingField && (
        <DocumentFieldEditor
          field={editingField}
          onClose={() => setEditingField(undefined)}
          onRefresh={() => refreshComposition.current?.()}
        />
      )}
    </div>
  );
}
