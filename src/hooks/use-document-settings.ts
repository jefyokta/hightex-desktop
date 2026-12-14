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
import { useCallback, useEffect, useRef, useState } from "react";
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

interface SettingsDraft {
  document: HighTexDocument;
  original: HighTexDocument;
}

/** Own settings drafts and subscriptions; views never write document records directly. */
export function useDocumentSettings(documentId?: string) {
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
    if (!documentId) return;
    let mounted = true;
    let profileRevision = 0;
    let documentRevision = 0;
    let subscription: Subscription | undefined;

    const load = async () => {
      const status = await refreshCloudAcademic(documentId);
      cloudLocked.current = status.locked;
      const available = await useIPC("hightex").hightex.categoryFormats().catch(() => {
        if (mounted) toast.error(t("dashboard.categories_failed"));
        return [];
      });
      if (!mounted) return;
      setCategories(available);
      setAcademic(status);
      subscription = liveQuery(() => db.documents.get(documentId)).subscribe({
        next: (stored) => {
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
              ),
              original: document,
            }));
          };
          if (cloudLocked.current) {
            commit();
            return;
          }
          void getWorkspaceAuthorProfile()
            .then(commit)
            .catch((error) => {
              console.error("Could not refresh document settings", error);
              commit();
            });
        },
        error: (error) =>
          console.error("Could not observe document settings", error),
      });
    };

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

    void load();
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
  }, [db, documentId]);

  const document =
    draft && draft.document.id === documentId ? draft.document : undefined;
  const dirty = Boolean(
    document && JSON.stringify(document) !== JSON.stringify(draft?.original),
  );

  const persistDraft = useCallback(async () => {
    if (!document) return;
    const saved = await db.updateDocumentDraft(document, draft?.original);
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
    selectCategory,
  };
}
