import { editorClipboard } from "@/workspaces/editor/clipboard";
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { useEffect, useRef, useState } from "react";
import type { MathfieldElement } from "mathlive";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createPortal } from "react-dom";
import { useAppLanguage } from "@/hooks/use-app-language";
import { t } from "@/utils/lang";
import { mathEditorEvent, type FormulaRequest } from "./request";
import { mathPresentation } from "./presentation";
import { pastedFormula } from "./clipboard";
import "@/css/math-editor.css";

const keys = [
  ["a/b", "\\frac{#@}{#?}"], ["√", "\\sqrt{#@}"], ["x²", "#@^{#?}"], ["x₂", "#@_{#?}"],
  ["∫", "\\int_{#?}^{#?}#?\\,dx"], ["∑", "\\sum_{#?}^{#?}#?"], ["▦", "\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}"],
  ["π", "\\pi"], ["α", "\\alpha"], ["β", "\\beta"], ["θ", "\\theta"], ["∞", "\\infty"],
  ["±", "\\pm"], ["×", "\\times"], ["≤", "\\le"], ["≥", "\\ge"], ["≠", "\\ne"], ["→", "\\to"],
];

type Pending = FormulaRequest & { state: Editor["state"] };

export function MathEditor({editor}: {editor: Editor}) {
  const [request, setRequest] = useState<Pending>();
  useEffect(() => {
    const dom = editor.view.dom;
    const handle = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      event.preventDefault();
      setRequest({ ...event.detail, state: editor.state });
    };
    dom.addEventListener(mathEditorEvent, handle);
    return () => dom.removeEventListener(mathEditorEvent, handle);
  }, [editor]);
  return request ? <FormulaDialog editor={editor} request={request} close={() => setRequest(undefined)} /> : null;
}

function FormulaDialog({editor, request, close}: {editor: Editor; request: Pending; close(): void}) {
  useAppLanguage();
  const [latex, setLatex] = useState(request.latex);
  const [block, setBlock] = useState(request.mode === "block");
  const [visual, setVisual] = useState(true);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<MathfieldElement>();
  const preview = mathPresentation(latex, block);
  const invalid = preview.invalid || latex.includes("\\placeholder");
  const {state, pos} = request;
  const node = pos === undefined ? undefined : state.doc.nodeAt(pos);
  const id = node?.attrs.id;

  // Native modality keeps transient scroll-lock styles out of the chapter CSS.
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => {
      element.close();
      if (!editor.isDestroyed) editor.view.focus();
    };
  }, [editor]);

  useEffect(() => {
    if (!visual) return;
    let alive = true;
    const initial = latex;
    const input = () => {
      if (field.current) setLatex(field.current.getValue("latex"));
    };
    // Reuse the editor's bundled KaTeX fonts. Adding another global font sheet
    // while a document is open would invalidate its presentation fingerprint.
    void import("mathlive").then(({ MathfieldElement }) => {
      if (!alive || !host.current) return;
      MathfieldElement.fontsDirectory = null;
      MathfieldElement.soundsDirectory = null;
      const mf = new MathfieldElement();
      field.current = mf;
      mf.mathVirtualKeyboardPolicy = "manual";
      mf.setAttribute("aria-label", t("writing.mathTitle"));
      mf.setAttribute("placeholder", t("writing.mathHint"));
      mf.setValue(initial, {silenceNotifications: true});
      mf.addEventListener("input", input);
      host.current.replaceChildren(mf);
      mf.menuItems = [];
      mf.focus();
    }).catch(error => {
      if (alive) console.warn("MathLive initialization failed", error);
      if (alive) { setFailed(true); setVisual(false); }
    });
    return () => {
      alive = false;
      field.current?.removeEventListener("input", input);
      field.current?.remove();
      field.current = undefined;
    };
  }, [visual]);

  const apply = (remove = false) => {
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== state.doc) {
      toast.error(t("writing.mathConflict"));
      return;
    }
    const tr = closeHistory(editor.state.tr);
    if (node && pos !== undefined) {
      if (remove) tr.delete(pos, pos + node.nodeSize);
      else if (latex !== request.latex) tr.setNodeMarkup(pos, undefined, { ...node.attrs, latex });
    } else {
      const type = state.schema.nodes[block ? "blockMath" : "mathInline"];
      if (!type) return;
      tr.setSelection(state.selection).replaceSelectionWith(type.create({ latex }), false);
    }
    if (tr.docChanged) {
      editor.view.dispatch(tr.scrollIntoView());
      editor.view.dispatch(closeHistory(editor.state.tr));
    }
    close();
  };

  return createPortal(
    <dialog ref={dialog} data-editor-ui="" className="formula-dialog rounded-xl bg-popover p-5 text-sm text-popover-foreground shadow-xl"
      aria-label={t("writing.mathTitle")} onCancel={close}
      onKeyDown={event => event.stopPropagation()}
      onPasteCapture={event => {
        const formula = pastedFormula(event.clipboardData);
        if (!formula) return;
        event.preventDefault();
        event.stopPropagation();
        if (visual && field.current) field.current.insert(formula.latex, {format:"latex"});
        else {
          const target = event.target;
          if (target instanceof HTMLTextAreaElement) {
            target.setRangeText(formula.latex, target.selectionStart, target.selectionEnd, "end");
            setLatex(target.value);
          }
        }
      }}>
      <h2 className="text-base font-semibold">{t("writing.mathTitle")}</h2>
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant={visual ? "secondary" : "ghost"} aria-pressed={visual} disabled={failed}
          onClick={() => setVisual(true)}>{t("writing.mathVisual")}</Button>
        <Button size="sm" variant={!visual ? "secondary" : "ghost"} aria-pressed={!visual}
          onClick={() => setVisual(false)}>LaTeX</Button>
        {!node && <select className="ml-auto rounded-md bg-muted p-1.5" value={block ? "block" : "inline"}
          aria-label={t("writing.mathTitle")} onChange={e => setBlock(e.target.value === "block")}>
          <option value="inline">{t("writing.mathInline")}</option>
          <option value="block">{t("writing.mathBlock")}</option>
        </select>}
      </div>
      {failed && <p role="alert">{t("writing.mathLoad")}</p>}
      {visual ? <>
        <div ref={host} className="formula-field"/>
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-9" role="group" aria-label={t("writing.mathSymbols")}>
          {keys.map(([label, command]) => <Button key={label} size="sm" variant="outline"
            onMouseDown={e => e.preventDefault()} onClick={() => {
              field.current?.focus();
              field.current?.insert(command, {format:"latex"});
            }}>{label}</Button>)}
        </div>
      </> : <textarea aria-label="LaTeX" autoFocus rows={4} className="rounded-md border p-3 font-mono"
        placeholder={t("writing.mathHint")} value={latex} onChange={e => setLatex(e.target.value)} />}
      <section>
        <span className="text-xs text-muted-foreground">{t("writing.mathPreview")}</span>
        <div className="formula-preview" dangerouslySetInnerHTML={{__html:preview.html}} />
        {invalid && <p role="alert" className="text-destructive">{t("writing.mathInvalid")}</p>}
      </section>
      <footer className="flex flex-wrap items-center gap-2">
        {node && block && id && <Button variant="outline" size="sm" onClick={() =>
          editorClipboard.writeText(id).then(
            () => toast.success(t("editor.inline.equation_copied")),
            () => toast.error(t("citation.copy_failed")),
          )}>
          {t("editor.inline.quote")}</Button>}
        {node && <Button variant="destructive" size="sm" onClick={() => apply(true)}>{t("editor.inline.delete")}</Button>}
        <Button variant="ghost" className="ml-auto" size="sm" onClick={close}>{t("writing.mathBack")}</Button>
        <Button size="sm" onClick={() => apply()} disabled={!latex.trim() || invalid}>{t("writing.mathApply")}</Button>
      </footer>
    </dialog>, document.body);
}
