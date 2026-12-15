import { toast } from "sonner";
import { DocumentCategoryChange } from "@/editor/storage/document-category-change";
import { Document } from "@/editor/document";
import { flushDocumentChanges } from "@/editor/document/files/archive";
import { ActionCanceled } from "@/exception/action-canceled";
import { CategoryPackageUnavailable } from "@/exception/category-package-error";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import { useCurrentEditor } from "./use-editor";
import { useIPC } from "@/hooks/use-ipc";
import { createContext, createElement, type PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from "react";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { documentDrafts, previewDocumentDraft } from "@/editor/document-drafts";
import { liveQuery, type Subscription } from "dexie";
import { Manager } from "@/editor/manager";
import { refreshCloudAcademic } from "@/cloud/academic-data";
import {
  getWorkspaceAuthorProfile,
  invalidateWorkspaceAuthorProfile,
  resolveAuthorProfile,
} from "@/utils/document-profile";

export type DocumentSettingsPatch = Partial<
  Pick<HighTexDocument, "title" | "altTitle">
>;

function withDocumentSource(
  document: HighTexDocument,
  source: string,
  value: unknown,
): HighTexDocument | undefined {
  const parts = source.split(".");
  if (parts[0] !== "document" || parts.some((part) => !/^[A-Za-z][A-Za-z0-9]*$/.test(part))) return;
  if (parts[1] === "title" && parts.length === 2 && typeof value === "string")
    return { ...document, title: value };
  if (parts[1] === "altTitle" && parts.length === 2 && typeof value === "string")
    return { ...document, altTitle: value };
  if (
    parts[1] === "keywords" &&
    parts.length === 3 &&
    (parts[2] === "english" || parts[2] === "indonesian") &&
    Array.isArray(value) &&
    value.every((item) => typeof item === "string")
  ) {
    const language = parts[2];
    return {
      ...document,
      keywords: { ...document.keywords, [language]: value as string[] },
    };
  }
  if (parts[1] !== "config" || parts.length < 3) return;
  const config = structuredClone(document.config) as Record<string, unknown>;
  let target = config;
  for (const part of parts.slice(2, -1)) {
    const child = target[part];
    if (child == null) target[part] = {};
    else if (typeof child === "object" && !Array.isArray(child))
      target[part] = structuredClone(child);
    else return;
    target = target[part] as Record<string, unknown>;
  }
  target[parts[parts.length - 1]] = value;
  return { ...document, config: config as HighTexConfig };
}

interface SettingsDraft {
  document: HighTexDocument;
  original: HighTexDocument;
}

/** Own settings drafts and subscriptions; views never write document records directly. */
function useDocumentSettingsState(documentId?: string, active = true) {
  const { editor } = useCurrentEditor();
  const db = HighTexDB.getInstance();
  const [draft, setDraft] = useState<SettingsDraft>();
  const [categories, setCategories] = useState<CategoryFormatListItem[]>([]);
  const [academic, setAcademic] = useState<
    Awaited<ReturnType<typeof refreshCloudAcademic>>
  >({ locked: false });
  const [saving, setSaving] = useState(false);
  // Cloud-locked author identity is academic data, not the viewer's workspace.
  const cloudLocked = useRef(false);

  useEffect(() => {
    if (!active || !documentId) return;
    let mounted = true;
    let profileRevision = 0;
    let documentRevision = 0;
    let subscription: Subscription | undefined;

    const commitStoredDocument = (stored: HighTexDocument | undefined) => {
      const revision = ++documentRevision;
      if (!stored) return;
      const commit = (
        profile?: Awaited<ReturnType<typeof getWorkspaceAuthorProfile>>,
      ) => {
        if (!mounted || revision !== documentRevision) return;
        const document: HighTexDocument = {
          ...stored,
          authorProfileMode: "workspace",
          profile: cloudLocked.current
            ? stored.profile
            : resolveAuthorProfile(stored, profile),
        };
        setDraft((current) => ({
          document: previewDocumentDraft(
            document,
            current?.document,
            current?.original,
            { keywords: true },
          ),
          original: document,
        }));
      };
      if (cloudLocked.current) {
        commit();
        return;
      }
      // Populate the local document immediately; the workspace profile can
      // enrich the settings draft when its separate IPC read completes.
      commit();
      void getWorkspaceAuthorProfile()
        .then(commit)
        .catch((error) => {
          console.error("Could not refresh document settings", error);
          commit();
        });
    };

    // The document's local IndexedDB record is available offline. Do not make
    // opening the sidebar depend on cloud academic or category requests.
    subscription = liveQuery(() => db.documents.get(documentId)).subscribe({
      next: commitStoredDocument,
      error: (error) =>
        console.error("Could not observe document settings", error),
    });

    void refreshCloudAcademic(documentId)
      .then(async (status) => {
        if (!mounted) return;
        cloudLocked.current = status.locked;
        setAcademic(status);
        commitStoredDocument(await db.documents.get(documentId));
      })
      .catch((error) =>
        console.error("Could not refresh document academic settings", error),
      );

    void useIPC("hightex").hightex.categoryFormats()
      .then((available) => {
        if (mounted) setCategories(available);
      })
      .catch(() => {
        if (mounted) toast.error(t("dashboard.categories_failed"));
      });

    const refreshProfile = () => {
      if (cloudLocked.current) return;
      const revision = ++profileRevision;
      // The settings listener can run before the profile owner's cache listener.
      invalidateWorkspaceAuthorProfile();
      void getWorkspaceAuthorProfile()
        .then((profile) => {
          if (!mounted || revision !== profileRevision) return;
          setDraft((current) => {
            if (!current || current.document.id !== documentId) return current;
            return {
              document: {
                ...current.document,
                profile: resolveAuthorProfile(current.document, profile),
              },
              original: {
                ...current.original,
                profile: resolveAuthorProfile(current.original, profile),
              },
            };
          });
        })
        .catch((error) =>
          console.error("Could not refresh workspace profile", error),
        );
    };

    const offProfile = useIPC("profile").profile.onChange?.(refreshProfile);
    const offSession = useIPC("session").session.onChange?.(refreshProfile);
    const offCategories = useIPC("hightex").hightex.onCategoriesChanged?.(
      () => {
        void useIPC("hightex")
          .hightex.categoryFormats()
          .then((categories) => {
            if (mounted) setCategories(categories);
          })
          .catch((error) =>
            console.error("Could not reload categories", error),
          );
      },
    );

    return () => {
      mounted = false;
      subscription?.unsubscribe();
      offProfile?.();
      offSession?.();
      offCategories?.();
    };
  }, [active, db, documentId]);

  const document =
    draft && draft.document.id === documentId ? draft.document : undefined;
  const dirty = Boolean(
    document && JSON.stringify(document) !== JSON.stringify(draft?.original),
  );

  const persistDraft = useCallback(async () => {
    if (!document) return;
    const saved = await db.updateDocumentDraft(document, draft?.original, { keywords: true });
    let profile: Awaited<
      ReturnType<typeof getWorkspaceAuthorProfile>
    > | undefined;
    if (!cloudLocked.current) {
      try {
        profile = await getWorkspaceAuthorProfile();
      } catch (error) {
        console.error("Could not refresh the settings profile", error);
      }
    }
    const resolved: HighTexDocument = {
      ...saved,
      authorProfileMode: "workspace",
      profile: cloudLocked.current
        ? saved.profile
        : profile
          ? resolveAuthorProfile(saved, profile)
          : saved.profile,
    };
    setDraft((current) => {
      if (!current || current.document.id !== document.id) return current;
      return {
        // A completed save accepts its own snapshot, not edits made while it was writing.
        document: current.document === document ? resolved : current.document,
        original: resolved,
      };
    });
  }, [db, document, draft?.original]);

  useEffect(() => {
    if (!document || !dirty) return;
    const pending = {
      document,
      original: draft?.original,
      commit: persistDraft,
    };
    documentDrafts.set(document.id, pending);
    Manager.app.dispatch("document:draft-changed", {
      documentId: document.id,
      pending: true,
    });
    return () => {
      if (documentDrafts.get(document.id) !== pending) return;
      documentDrafts.delete(document.id);
      Manager.app.dispatch("document:draft-changed", {
        documentId: document.id,
        pending: false,
      });
    };
  }, [document, dirty, persistDraft, draft?.original]);

  const save = async () => {
    setSaving(true);
    try {
      await persistDraft();
    } catch (error) {
      console.error("Could not save document settings", error);
      toast.error(
        error instanceof ShouldNotified
          ? error.description
          : t("dashboard.save_failed"),
      );
    } finally {
      setSaving(false);
    }
  };

  const update = (patch: DocumentSettingsPatch) => {
    setDraft(
      (current) =>
        current && { ...current, document: { ...current.document, ...patch } },
    );
  };

  const updateConfig = (patch: Partial<HighTexConfig>) => {
    setDraft(
      (current) =>
        current && {
          ...current,
          document: {
            ...current.document,
            config: { ...current.document.config, ...patch },
          },
        },
    );
  };

  const saveSource = async (source: string, value: unknown) => {
    if (!document || !draft?.original) throw Error("Document settings are unavailable");
    const changed = withDocumentSource(draft.original, source, value);
    if (!changed) throw Error("This document field cannot be updated");
    const saved = await db.updateDocumentDraft(changed, draft.original, {
      keywords: true,
    });
    setDraft((current) => {
      if (!current || current.document.id !== saved.id) return current;
      return {
        document: previewDocumentDraft(
          saved,
          current.document,
          current.original,
          { keywords: true },
        ),
        original: saved,
      };
    });
  };

  const selectCategory = async (category: string) => {
    const selection = categories.find((item) => String(item.category.id) === category);
    if (!document || !selection || document.category === category || saving) return;
    const chapter = Document.current;
    if (chapter?.getDocumentId() !== document.id || chapter.getVersion() || editor?.view.composing) return;
    setSaving(true);
    const editable = editor?.isEditable;
    try {
      const flushed = flushDocumentChanges(document.id, editor, chapter);
      if (editable) editor?.setEditable(false, false);
      await flushed;
      await new DocumentCategoryChange(db).apply(document, selection);
    } catch (error) {
      if (editable && !editor?.isDestroyed) editor?.setEditable(true, false);
      if (!(error instanceof ActionCanceled))
        toast.error(error instanceof ShouldNotified || error instanceof CategoryPackageUnavailable
          ? error.description : t("dashboard.save_failed"));
    } finally {
      setSaving(false);
    }
  };

  const selectedCategory = categories.find(
    ({ category }) => String(category.id) === document?.category,
  )?.category;
  const isIntern = selectedCategory
    ? selectedCategory.variant === "intern"
    : Boolean(document?.config.intern);

  return {
    document,
    categories,
    academic,
    dirty,
    saving,
    isIntern,
    save,
    update,
    updateConfig,
    saveSource,
    selectCategory,
  };
}

type DocumentSettings = ReturnType<typeof useDocumentSettingsState>;
const DocumentSettingsContext = createContext<DocumentSettings | undefined>(undefined);

export function DocumentSettingsProvider({ documentId, children }: PropsWithChildren<{ documentId?: string }>) {
  const settings = useDocumentSettingsState(documentId);
  return createElement(DocumentSettingsContext.Provider, { value: settings }, children);
}

export function useDocumentSettings(documentId?: string) {
  const settings = useContext(DocumentSettingsContext);
  const standalone = useDocumentSettingsState(documentId, !settings);
  return settings ?? standalone;
}
