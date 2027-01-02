import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, CircleCheck, Download, LoaderCircle, Minus, Plus, Upload, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppLanguage } from "@/hooks/use-app-language";
import { ShouldReport } from "@/exception/should-report";
import { t } from "@/utils/lang";
import { diagramEvent, type DiagramRequest } from "./request";
import { downloadSource, maxSourceBytes, templates } from "./source";
import { TemplateList } from "./template-list";
import { workspaceTemplates, type DiagramTemplate } from "./templates";

export function DiagramEditor({ editor }: { editor: Editor }) {
  const [request, setRequest] = useState<DiagramRequest>();
  useEffect(() => {
    const dom = editor.view.dom;
    const open = (event: Event) => setRequest((event as CustomEvent<DiagramRequest>).detail);
    dom.addEventListener(diagramEvent, open);
    return () => dom.removeEventListener(diagramEvent, open);
  }, [editor]);
  return request && <DiagramDialog request={request} close={() => {
    setRequest(undefined);
    if (!editor.isDestroyed) editor.commands.focus();
  }} />;
}

function DiagramDialog({ request, close }: { request: DiagramRequest; close(): void }) {
  useAppLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState(request.content ?? templates.flowchart);
  const [selected, setSelected] = useState<DiagramTemplate>();
  const [saved, setSaved] = useState<DiagramTemplate[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const source = selected?.code ?? code;
  const [preview, setPreview] = useState<{ code: string; blob: Blob; url: string }>();
  const [zoom, setZoom] = useState(100);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = preview && preview.code === source && !error;

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  useEffect(() => {
    const cancel = new AbortController();
    setError("");
    const timer = setTimeout(async () => {
      try {
        const { renderDiagram } = await import("./render");
        const blob = await renderDiagram(source, cancel.signal);
        if (!cancel.signal.aborted) setPreview({ code: source, blob, url: URL.createObjectURL(blob) });
      } catch (cause) {
        if (cancel.signal.aborted) return;
        if (cause instanceof Error && cause.name === "TimeoutError") setError(t("diagram.timeout"));
        else if (cause instanceof Error && cause.name === "DiagramInputError") setError(cause.message);
        else {
          setError(t("diagram.failed"));
          throw new ShouldReport("Rendering diagram", cause);
        }
      }
    }, 300);
    return () => { clearTimeout(timer); cancel.abort(); };
  }, [source]);

  async function load(file: File) {
    if (!/\.mmd$/i.test(file.name)) return setError(t("diagram.invalidFile"));
    if (file.size > maxSourceBytes) return setError(t("diagram.large"));
    setBusy(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
      setCode(text);
      setError("");
    } catch {
      setError(t("diagram.invalidFile"));
    } finally {
      setBusy(false);
    }
  }

  function browse() {
    setNaming(false);
    setNotice("");
    setSelected({ name: t("diagram.flowchart"), code: templates.flowchart });
    try {
      setSaved(workspaceTemplates.list());
    } catch {
      setNotice(t("diagramTemplates.failed"));
    }
  }

  function saveTemplate() {
    if (!valid || !name.trim()) return;
    try {
      if (!workspaceTemplates.save(name, code)) {
        setNotice(t("diagramTemplates.duplicate"));
        return;
      }
      setNaming(false);
      setName("");
      setNotice(t("diagramTemplates.savedNotice"));
    } catch {
      setNotice(t("diagramTemplates.failed"));
    }
  }

  function remove(template: DiagramTemplate) {
    try {
      workspaceTemplates.remove(template);
      setSaved(items => items.filter(item => item !== template));
      if (selected === template) setSelected({ name: t("diagram.flowchart"), code: templates.flowchart });
    } catch {
      setNotice(t("diagramTemplates.failed"));
    }
  }

  function cancel() {
    if (selected || naming) {
      setSelected(undefined);
      setNaming(false);
      setName("");
      setNotice("");
    } else if (!busy) close();
  }

  async function save() {
    if (!valid || busy) return;
    if (selected) {
      setCode(selected.code);
      cancel();
      return;
    }
    if (naming) return saveTemplate();
    setBusy(true);
    try {
      if (await request.save(preview.blob, code)) close();
      else setError(t("diagram.conflict"));
    } catch (cause) {
      throw new ShouldReport("Saving diagram", cause);
    } finally {
      setBusy(false);
    }
  }

  const title = t(request.content === undefined ? "diagram.insert" : "diagram.edit");
  return createPortal(
    <dialog ref={dialog} data-editor-ui="" aria-label={title}
      className="writing-context m-auto max-h-[92dvh] w-[min(1050px,94vw)] overflow-auto rounded-[10px] bg-popover text-sm text-popover-foreground shadow-xl backdrop:bg-black/35"
      onCancel={event => { event.preventDefault(); cancel(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
          event.preventDefault();
          if (!event.repeat) void save();
        }
      }}>
      <header className="flex flex-wrap items-center gap-2 border-b px-5 py-4">
        <h2 className="mr-auto flex items-center gap-3 text-xl font-semibold tracking-tight">
          <Workflow className="size-5 text-(--workspace-brand-text)" aria-hidden />
          {selected ? t("diagram.template") : title}
        </h2>
        {!selected && !naming && <>
          <Button data-browse-templates size="sm" variant="outline" disabled={busy} onClick={browse}>
            {t("diagram.template")}
          </Button>
          <Button data-save-template size="sm" variant="outline" disabled={!valid || busy}
            onClick={() => { setNaming(true); setNotice(""); }}>
            {t("diagramTemplates.saveAs")}
          </Button>
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium hover:bg-muted focus-within:ring-2 has-disabled:opacity-50">
            <Upload className="size-4" aria-hidden /> {t("diagram.upload")}
            <input type="file" className="sr-only" accept=".mmd" disabled={busy} onChange={event => {
              const file = event.target.files?.[0];
              if (file) void load(file);
              event.target.value = "";
            }} />
          </label>
          <Button size="sm" variant="outline" onClick={() => downloadSource(code)}>
            <Download /> {t("diagram.download")}
          </Button>
        </>}
      </header>
      {naming && (
        <form className="flex items-center gap-2 px-5 pt-3" onSubmit={event => {
          event.preventDefault();
          saveTemplate();
        }}>
          <input required autoFocus maxLength={100} value={name} onChange={event => { setName(event.target.value); setNotice(""); }}
            className="h-8 min-w-0 flex-1 rounded-md border px-3" placeholder={t("diagramTemplates.name")}
            aria-label={t("diagramTemplates.name")} />
          <Button size="sm" disabled={!valid || !name.trim()} type="submit">{t("diagram.save")}</Button>
          <Button size="sm" type="button" variant="ghost" onClick={cancel}>{t("diagram.cancel")}</Button>
        </form>
      )}
      {notice && <p role="status" className="px-5 pt-2 text-xs">{notice}</p>}
      <div className="grid h-[min(58dvh,640px)] min-h-72 grid-rows-2 gap-4 px-5 pt-3 pb-5 font-medium md:grid-cols-2 md:grid-rows-1">
        {selected ? (
          <TemplateList selected={selected} saved={saved} choose={setSelected} remove={remove} />
        ) : (
          <label className="flex min-h-0 flex-col gap-2">
            <span className="flex h-8 items-center">{t("diagram.code")}</span>
            <textarea autoFocus spellCheck={false} readOnly={busy} value={code}
              aria-invalid={!!error} aria-describedby="diagram-validation"
              className="min-h-0 flex-1 resize-none rounded-lg border bg-muted/50 p-4 font-mono text-[13px] leading-6 font-normal aria-invalid:border-destructive"
              onChange={event => setCode(event.target.value)} />
          </label>
        )}
        <section className="flex min-h-0 min-w-0 flex-col gap-2">
          <div className="flex h-8 items-center gap-2">
            <span className="mr-auto">{t("diagram.preview")}</span>
            <Button size="icon-sm" variant="ghost" aria-label={t("diagram.zoomOut")} disabled={zoom <= 25} onClick={() => setZoom(zoom - 25)}><Minus /></Button>
            <button className="h-8 min-w-12 rounded-md text-xs tabular-nums hover:bg-muted" onClick={() => setZoom(100)}>{zoom}%</button>
            <Button size="icon-sm" variant="ghost" aria-label={t("diagram.zoomIn")} disabled={zoom >= 400} onClick={() => setZoom(zoom + 25)}><Plus /></Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-white p-3" aria-busy={!valid && !error}>
            {!preview && (
              <div className="grid h-full place-items-center text-zinc-500" aria-hidden>
                {error ? <CircleAlert /> : <LoaderCircle className="motion-safe:animate-spin" />}
              </div>
            )}
            {preview && <img alt={t("diagram.preview")} className="mx-auto max-w-none object-contain"
              style={{ width: zoom + "%", height: zoom + "%" }} src={preview.url} />}
          </div>
        </section>
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-4">
        <div id="diagram-validation" role="status"
          className="mr-auto flex max-h-24 min-w-0 flex-auto basis-60 items-start gap-2 overflow-auto text-[13px] leading-5 text-muted-foreground">
          {error ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> :
            valid ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-(--workspace-success)" /> :
              <LoaderCircle className="mt-0.5 size-4 shrink-0 motion-safe:animate-spin" />}
          <div className="min-w-0 whitespace-pre-wrap wrap-anywhere">
            {error ? <p className="text-destructive">{error}</p> : t(valid ? "diagram.valid" : "diagram.working")}
            {preview && !valid && <p>{t("diagram.stale")}</p>}
          </div>
        </div>
        {!naming && <>
          <Button variant="ghost" disabled={busy} onClick={cancel}>{t("diagram.cancel")}</Button>
          <Button className="bg-(--workspace-brand) text-(--workspace-brand-ink) hover:bg-(--workspace-brand-hover)"
            disabled={!valid || busy} onClick={save}>
            {selected ? t("diagramTemplates.apply") : request.content === undefined ? title : t("diagram.save")}
          </Button>
        </>}
      </footer>
    </dialog>, document.body);
}
