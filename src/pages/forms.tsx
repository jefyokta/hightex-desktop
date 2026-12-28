import { useEffect, useMemo, useRef, useState } from "react";
import { refreshCloudAcademic } from "@/cloud/academic-data";
import { liveQuery } from "dexie";
import { Link } from "react-router-dom";
import { Eye, FilePenLine, FileStack, Loader2 } from "lucide-react";
import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { Page, PageNotice } from "@/components/dashboard/page";
import { EmptyState } from "@/components/dashboard/empty-state";
import { FormInputs } from "@/components/forms/form-inputs";
import { FormDraftRecovery } from "@/components/forms/form-draft-recovery";
import { FormDocumentPicker } from "@/components/forms/form-document-picker";
import { FormWorkspace } from "@/components/forms/form-workspace";
import { scrollToFormSection } from "@/components/forms/form-navigation";
import { useFormDraft } from "@/forms/use-form-draft";
import {
  emptyWorkspaceFormDraft,
  formDraftData,
  updateFormDraft,
} from "@/forms/draft";
import {
  documentFormData,
  resolveFormData,
  type FormStage,
} from "@/forms/model";
import { confirm } from "@/utils/confirm";
import { Button } from "@/components/ui/button";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { t } from "@/utils/lang";

export function Forms() {
  useAppLanguage();
  const {
    draft,
    setDraft,
    legacy,
    failed: draftFailed,
    saveFailed,
    retry: retryDraft,
  } = useFormDraft();
  const [busy, setBusy] = useState(false);
  const [documents, setDocuments] = useState<HighTexDocument[]>([]);
  const [atPreview, setAtPreview] = useState(false);
  const [documentId, setDocumentId] = useState("");
  const [profile, setProfile] = useState<DocumentProfile>();
  const [profileFailed, setProfileFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    const refreshProfile = () => {
      setProfileFailed(false);
      void useIPC("profile")
        .profile?.get()
        .then((nextProfile) => {
          if (active) setProfile(nextProfile);
        })
        .catch(() => {
          if (active) setProfileFailed(true);
        });
    };
    refreshProfile();
    window.addEventListener("focus", refreshProfile);
    const offProfile = useIPC("profile").profile.onChange?.(refreshProfile);
    const offSession = useIPC("session").session?.onChange?.(refreshProfile);
    const subscription = liveQuery(() =>
      HighTexDB.getMainDocuments(),
    ).subscribe({
      next: (docs) => {
        if (!active) return;
        setDocuments(
          docs.sort(
            (a, b) =>
              new Date(b.updatedAt ?? 0).getTime() -
              new Date(a.updatedAt ?? 0).getTime(),
          ),
        );
        setDocumentId((selected) =>
          docs.some((document) => document.id === selected) ? selected : "",
        );
        setLoading(false);
      },
      error: () => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      },
    });
    return () => {
      active = false;
      subscription.unsubscribe();
      window.removeEventListener("focus", refreshProfile);
      offProfile?.();
      offSession?.();
    };
  }, [retry]);

  const document = documents.find((doc) => doc.id === documentId);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!documentId) return;
    let active = true;
    const refresh = () => {
      void refreshCloudAcademic(documentId).then(status => {
        if (active) setOffline(Boolean(status.error));
      }).catch(() => { if (active) setOffline(true); });
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [documentId]);
  const output = useRef<HTMLDivElement>(null);
  const entry = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    const section = output.current;
    const panel = section?.closest("#workspace-content");
    if (!section || !panel) {
      setAtPreview(false);
      return;
    }
    const update = () => {
      const top =
        section.getBoundingClientRect().top -
        panel.getBoundingClientRect().top;
      setAtPreview(top < panel.clientHeight / 3);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    if (section.parentElement) observer.observe(section.parentElement);
    panel.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      panel.removeEventListener("scroll", update);
    };
  }, [document?.id, loading, profileFailed, error]);

  const contexts = useMemo(() => {
    if (!draft) return;
    const intern = documents.find((doc) => doc.id === draft.values.internId);
    const resolve = (stage: FormStage) => {
      const source = documentFormData(document, intern, stage, profile);
      return {
        source,
        data: resolveFormData(source, formDraftData({ ...draft, stage }), document?.cloudAcademic?.schedule?.[stage] !== undefined),
      };
    };
    return { proposal: resolve("proposal"), defense: resolve("defense") };
  }, [document, documents, draft, profile]);

  return (
    <Page
      tone="ink"
      className="workspace-forms"
      title={t("forms.title")}
      description={
        atPreview && draft
          ? t(`forms.${draft.stage}`)
          : t("forms.subtitle")
      }
      actions={
        document &&
        draft &&
        contexts &&
        profile &&
        !profileFailed &&
        !loading &&
        !error && (
          <Button
            type="button"
            variant={atPreview ? "secondary" : "default"}
            className={atPreview ? undefined : "workspace-primary"}
            disabled={busy}
            data-form-view={atPreview ? "data" : "preview"}
            onClick={() =>
              scrollToFormSection(atPreview ? entry.current : output.current)
            }
          >
            {atPreview ? <FilePenLine /> : <Eye />}
            {t(atPreview ? "forms.data_title" : "forms.data_to_preview")}
          </Button>
        )
      }
    >
      {(draftFailed || saveFailed) && (
        <PageNotice
          tone="destructive"
          action={
            draftFailed ? (
              <Button variant="secondary" onClick={retryDraft}>
                {t("forms.retry")}
              </Button>
            ) : undefined
          }
        >
          {t(draftFailed ? "forms.draft_load_failed" : "forms.storage_failed")}
        </PageNotice>
      )}
      {profileFailed && (
        <PageNotice
          tone="destructive"
          action={
            <Button
              variant="secondary"
              onClick={() => setRetry((value) => value + 1)}
            >
              {t("forms.retry")}
            </Button>
          }
        >
          {t("forms.profile_load_failed")}
        </PageNotice>
      )}
      {loading ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Loader2 className="size-4 animate-spin" />
          {t("forms.loading")}
        </p>
      ) : error ? (
        <PageNotice
          tone="destructive"
          action={
            <Button
              onClick={() => setRetry((value) => value + 1)}
              variant="secondary"
            >
              {t("forms.retry")}
            </Button>
          }
        >
          {t("forms.load_failed")}
        </PageNotice>
      ) : (
        <>
          {draft &&
          contexts &&
          profile &&
          !profileFailed ? (
            <>
              <fieldset
                ref={entry}
                tabIndex={-1}
                disabled={busy}
                className="min-w-0"
              >
                <div className="grid min-w-0 items-end gap-4 sm:grid-cols-[minmax(0,1fr)_18rem] lg:gap-7">
                  <FormDocumentPicker
                    id="forms-document"
                    documents={documents}
                    value={documentId}
                    disabled={busy}
                    onChange={setDocumentId}
                  />
                  <div className="space-y-2">
                    <span className="block text-xs font-medium">
                      {t("forms.stage")}
                    </span>
                    <div
                      data-tour="forms-stage"
                      className="forms-stage-picker grid grid-cols-2 gap-1"
                      role="group"
                      aria-label={t("forms.stage")}
                    >
                      {(["proposal", "defense"] as const).map((stage) => (
                        <Button
                          type="button"
                          key={stage}
                          disabled={busy}
                          variant="ghost"
                          className="h-auto min-h-7 whitespace-normal px-2 py-1 text-xs"
                          aria-pressed={draft.stage === stage}
                          onClick={() =>
                            setDraft((state) => ({ ...state, stage }))
                          }
                        >
                          {t(`forms.${stage}`)}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </fieldset>
              <div className="forms-desk space-y-6">
                <fieldset
                  tabIndex={-1}
                  id="forms-data"
                  disabled={busy}
                  className="min-w-0 space-y-4"
                >
                  <FormDraftRecovery
                    draft={draft}
                    legacy={legacy}
                    documents={documents}
                    onChange={setDraft}
                  />
                  {offline && document?.cloudAcademic && <p role="status">{t("cloud_academic.unavailable")}</p>}
                  <FormInputs
                    onReset={() =>
                      void (async () => {
                        if (
                          await confirm({
                            title: t("forms.reset_confirm"),
                            desc: t("forms.reset_hint"),
                          })
                        ) {
                          setDraft((state) => ({
                            ...emptyWorkspaceFormDraft(),
                            stage: state.stage,
                          }));
                        }
                      })()
                    }
                    contexts={contexts}
                    stage={draft.stage}
                    documents={documents}
                    selectedDocument={document}
                    internId={draft.values.internId ?? ""}
                    onInternChange={(internId) =>
                      setDraft((state) => ({
                        ...state,
                        values: { ...state.values, internId },
                        conflicts: state.conflicts.filter(
                          (conflict) => conflict.field !== "internId",
                        ),
                      }))
                    }
                    onChange={(stage, next) =>
                      setDraft((state) => ({
                        ...updateFormDraft(
                          { ...state, stage },
                          contexts[stage].data,
                          next,
                        ),
                        stage: state.stage,
                      }))
                    }
                  />
                </fieldset>
                {document ? (
                  <div
                    ref={output}
                    id="forms-output"
                    tabIndex={-1}
                    className="forms-output"
                  >
                    <FormWorkspace
                      key={document.id}
                      cloud={profile.isCloud}
                      proposalDate={contexts.proposal.data.eventDate}
                      document={document}
                      context={contexts[draft.stage]}
                      draft={draft}
                      setDraft={setDraft}
                      busy={busy}
                      setBusy={setBusy}
                    />
                  </div>
                ) : (
                  <EmptyState
                    data-tour="forms-empty"
                    compact
                    icon={<FileStack className="size-5" />}
                    title={t(
                      documents.length
                        ? "forms.start_hint"
                        : "forms.no_documents",
                    )}
                    action={
                      !documents.length ? (
                        <Button asChild variant="secondary" size="sm">
                          <Link to="/dashboard">
                            {t("forms.browse_documents")}
                          </Link>
                        </Button>
                      ) : undefined
                    }
                  />
                )}
              </div>
            </>
          ) : !profile && !profileFailed ? (
            <p role="status">{t("settings.profile.loading")}</p>
          ) : null}
        </>
      )}
    </Page>
  );
}
