import { useAppLanguage } from "@/hooks/use-app-language";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Braces, Check, LoaderCircle, Pencil, Plus, RotateCw, Trash2, X } from "lucide-react";
import { EmptyState } from "@/components/dashboard/empty-state";
import { TabHeader } from "./components/tab-header";
import { Storage } from "@/editor/storage";
import { useChapterStore } from "@/hooks/use-chapter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isStaticVar } from "@/utils/is-static-var";
import { t } from "@/utils/lang";
import { editorNotifications } from "@/editor/notifications";

type VariableValidationError = "invalid" | "reserved";

export const VariableTab = () => {
  useAppLanguage();
  const { id: routeDocumentId } = useParams();
  const chapter = useChapterStore((state) => state.chapter);
  const documentId =
    routeDocumentId && chapter?.document.id === routeDocumentId
      ? routeDocumentId
      : undefined;
  const assets = Storage.instance.assets;

  const [vars, setVars] = useState<Variable[]>([]);
  const [loading, setLoading] = useState(Boolean(routeDocumentId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [operationFailed, setOperationFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [creating, setCreating] = useState(false);
  const [newLine, setNewLine] = useState("");
  const [validationError, setValidationError] =
    useState<VariableValidationError>();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    setCreating(false);
    setNewLine("");
    setValidationError(undefined);
    setEditing(null);
    setDraft("");
    setOperationFailed(false);
  }, [routeDocumentId]);

  useEffect(() => {
    let active = true;
    if (!routeDocumentId) {
      setVars([]);
      setLoading(false);
      setLoadFailed(false);
      return () => {
        active = false;
      };
    }
    if (!documentId) {
      setVars([]);
      setLoading(true);
      setLoadFailed(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setLoadFailed(false);
    void assets.variables(documentId)
      .then((data) => {
        if (active) setVars(data);
      })
      .catch(() => {
        if (!active) return;
        setVars([]);
        setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assets, documentId, routeDocumentId, retry]);

  const sortedVars = useMemo(
    () =>
      [...vars].sort((a, b) => {
        const aStatic = isStaticVar(a.name);
        const bStatic = isStaticVar(b.name);
        if (aStatic && !bStatic) return -1;
        if (!aStatic && bStatic) return 1;
        return a.name.localeCompare(b.name);
      }),
    [vars],
  );

  const parseLine = (line: string) => {
    const idx = line.indexOf("=");
    if (idx === -1) return null;
    const name = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    return name ? { name, value } : null;
  };

  const runOperation = useCallback(
    async (operation: (targetDocumentId: string) => Promise<void>) => {
      if (!documentId || busy) return false;
      setBusy(true);
      setOperationFailed(false);
      try {
        await operation(documentId);
        setRetry((attempt) => attempt + 1);
        return true;
      } catch {
        setOperationFailed(true);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [busy, documentId],
  );

  const saveCreate = async () => {
    const parsed = parseLine(newLine);
    if (!parsed) {
      setValidationError("invalid");
      return;
    }
    if (isStaticVar(parsed.name)) {
      setValidationError("reserved");
      return;
    }
    setValidationError(undefined);
    const saved = await runOperation(async (targetDocumentId) => {
      await assets.setVar(parsed.name, parsed.value, targetDocumentId);
      editorNotifications.dispatch("var:updated", parsed);
    });
    if (saved) {
      setNewLine("");
      setCreating(false);
    }
  };

  const saveEdit = async (name: string) => {
    const saved = await runOperation(async (targetDocumentId) => {
      await assets.setVar(name, draft, targetDocumentId);
      editorNotifications.dispatch("var:updated", { name, value: draft });
    });
    if (saved) setEditing(null);
  };

  const remove = async (name: string) => {
    await runOperation(async (targetDocumentId) => {
      await assets.deleteVar(name, targetDocumentId);
      editorNotifications.dispatch("var:updated", { name, value: "" });
    });
  };

  const emptyState = !routeDocumentId
    ? "no_document"
    : !documentId
      ? "loading"
      : loading
        ? "loading"
        : loadFailed
          ? "error"
          : sortedVars.length === 0
            ? "empty"
            : undefined;

  const createButton = (
    <Button
      onClick={() => setCreating(true)}
      data-create-variable
      className="w-full justify-center gap-2"
      disabled={!documentId || loading || loadFailed}
    >
      <Plus className="size-4" />
      {t("editor.inline.add_variable")}
    </Button>
  );

  return (
    <div data-tour="editor-variables" className="flex h-full min-h-0 flex-col">
      <TabHeader title={t("editor.inline.variables_title")} desc={t("editor.inline.variables_description")}>
        {documentId && !loading && !loadFailed && (
          <span className="writing-variable-count">
            {t("editor.inline.variable_count", { count: sortedVars.length })}
          </span>
        )}
      </TabHeader>

      <div className="px-4 pb-3">
        {creating ? (
          <section data-editor-variable-form className="writing-variable-form">
            <div className="flex items-center gap-2">
              <span className="writing-variable-icon" aria-hidden="true">
                <Braces className="size-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">{t("editor.inline.variable_new_title")}</h3>
                <p className="text-xs text-muted-foreground">{t("editor.inline.variable_new_description")}</p>
              </div>
            </div>
            <Input
              autoFocus
              value={newLine}
              aria-label={t("editor.inline.variable_entry")}
              aria-invalid={Boolean(validationError)}
              placeholder={t("editor.inline.variable_placeholder")}
              onChange={(event) => {
                setNewLine(event.target.value);
                setValidationError(undefined);
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  void saveCreate();
                }
                if (event.key === "Escape" && !busy) {
                  setCreating(false);
                  setNewLine("");
                  setValidationError(undefined);
                }
              }}
              disabled={busy || !documentId}
            />
            {validationError && (
              <p role="alert" className="text-xs text-destructive">
                {t(`editor.inline.variable_${validationError}`)}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setCreating(false);
                  setNewLine("");
                  setValidationError(undefined);
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button size="sm" disabled={busy || !newLine.trim() || !documentId} onClick={() => void saveCreate()}>
                {busy ? <LoaderCircle className="motion-safe:animate-spin" /> : <Check />}
                {t("editor.inline.save")}
              </Button>
            </div>
          </section>
        ) : (
          emptyState !== "empty" && createButton
        )}
      </div>

      {operationFailed && (
        <div role="alert" className="mx-4 mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {t("editor.inline.variable_save_failed")}
        </div>
      )}

      <div className="writing-variable-list min-h-0 flex-1 space-y-2 overflow-auto overscroll-contain px-3 pb-4">
        {emptyState === "loading" && (
          <div role="status" className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-3 text-xs text-muted-foreground">
            <LoaderCircle className="size-4 motion-safe:animate-spin" />
            {t("editor.inline.loading_variables")}
          </div>
        )}
        {emptyState === "no_document" && (
          <div className="writing-panel-empty">
            <Braces className="size-7" />
            <p>{t("editor.inline.variable_no_document")}</p>
          </div>
        )}
        {emptyState === "error" && (
          <div role="alert" className="writing-panel-empty">
            <p>{t("editor.inline.variable_load_failed")}</p>
            <Button size="sm" variant="outline" onClick={() => setRetry((attempt) => attempt + 1)}>
              <RotateCw />
              {t("dashboard.retry")}
            </Button>
          </div>
        )}
        {emptyState === "empty" && !creating && (
          <EmptyState compact icon={<Braces />}
            title={t("editor.inline.no_variables")}
            description={t("editor.inline.variable_empty_description")}
            action={createButton}
          />
        )}

        {documentId && !loading && !loadFailed && sortedVars.map((variable) => {
          const locked = isStaticVar(variable.name);
          const isEditing = editing === variable.name;
          return (
            <article key={variable.name} data-editor-variable className="writing-variable-row">
              <span className="writing-variable-icon" aria-hidden="true">
                <Braces className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold" title={variable.name}>{variable.name}</p>
                {isEditing ? (
                  <Input
                    autoFocus
                    value={draft}
                    aria-label={t("editor.inline.variable_value_for", { name: variable.name })}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return;
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void saveEdit(variable.name);
                      }
                      if (event.key === "Escape" && !busy) setEditing(null);
                    }}
                    className="mt-1 h-8"
                    disabled={busy}
                  />
                ) : (
                  <p className="truncate text-xs text-muted-foreground" title={variable.value}>
                    {variable.value || "—"}
                  </p>
                )}
              </div>
              {!locked && (
                <div className="flex shrink-0 items-center gap-1">
                  {isEditing ? (
                    <>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t("editor.inline.save")}
                        title={t("editor.inline.save")}
                        disabled={busy}
                        onClick={() => void saveEdit(variable.name)}
                      >
                        {busy ? <LoaderCircle className="motion-safe:animate-spin" /> : <Check />}
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t("common.cancel")}
                        title={t("common.cancel")}
                        disabled={busy}
                        onClick={() => setEditing(null)}
                      >
                        <X />
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`${t("editor.inline.edit")} ${variable.name}`}
                        title={t("editor.inline.edit")}
                        disabled={busy}
                        onClick={() => {
                          setEditing(variable.name);
                          setDraft(variable.value);
                          setOperationFailed(false);
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`${t("editor.inline.delete")} ${variable.name}`}
                        title={t("editor.inline.delete")}
                        disabled={busy}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => void remove(variable.name)}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
