import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Maximize, Minimize, RefreshCw } from "lucide-react";
import { PageNotice } from "@/components/dashboard/page";
import { ListFilter } from "@/components/dashboard/list-filter";
import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";
import {
  buildFormFiles,
  type FormPrintInput,
} from "@/forms/model";

function PreviewFrame({
  input,
  index,
}: {
  input: FormPrintInput;
  index: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const [request] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const send = () =>
      frame.current?.contentWindow?.postMessage(
        { type: "forms:init", request, input, index },
        location.origin,
      );
    if (ready.current) send();
    setError("");
    const timeout = setTimeout(() => {
      setBusy(false);
      setError(t("forms.preview_failed"));
    }, 120000);
    const listener = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== location.origin ||
        event.data?.request !== request
      )
        return;
      if (event.data.type === "forms:ready") {
        ready.current = true;
        send();
      }
      if (event.data.type === "forms:rendered") {
        const paper =
          frame.current?.contentDocument?.querySelector<HTMLElement>(
            ".forms-paper",
          );
        if (paper && paper.offsetHeight) {
          frame.current?.style.setProperty(
            "--paper-ratio",
            String(paper.offsetWidth / paper.offsetHeight),
          );
        }
        clearTimeout(timeout);
        setBusy(false);
      }
      if (event.data.type === "forms:error") {
        clearTimeout(timeout);
        setBusy(false);
        setError(event.data.message);
      }
    };
    window.addEventListener("message", listener);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("message", listener);
    };
  }, [input, index, request, retry]);

  return error ? (
    <PageNotice
      tone="destructive"
      action={
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            ready.current = false;
            setBusy(true);
            setRetry((value) => value + 1);
          }}
        >
          <RefreshCw />
          {t("forms.retry")}
        </Button>
      }
    >
      {error}
    </PageNotice>
  ) : (
    <div className="forms-canvas relative overflow-hidden">
      {busy && (
        <div
          role="status"
          className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-background/85 text-xs"
        >
          <Loader2 className="size-4 animate-spin" />
          {t("forms.rendering")}
        </div>
      )}
      <iframe
        key={retry}
        ref={frame}
        title={t("forms.original_preview")}
        src={`/forms/print?request=${request}&retry=${retry}`}
        className="forms-frame block w-full rounded-lg border-0"
      />
    </div>
  );
}

export function FormPreview({ input }: { input: FormPrintInput }) {
  const files = useMemo(() => buildFormFiles(input), [input]);
  const [index, setIndex] = useState(0);
  const [fitWidth, setFitWidth] = useState(false);
  const [preview, setPreview] = useState(input);
  const actualIndex = Math.min(index, files.length - 1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPreview((previous) =>
        JSON.stringify(previous) === JSON.stringify(input) ? previous : input,
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [input]);

  return (
    <div data-form-preview data-fit={fitWidth ? "width" : "page"}>
      <div className="mb-2 flex items-center justify-between gap-2">
        {files.length > 1 ? (
          <div className="min-w-0 flex-1">
            <ListFilter
              label={t("forms.preview_sheet")}
              value={String(actualIndex)}
              onChange={(value) => setIndex(Number(value))}
              options={files.map((file, i) => ({
                value: String(i),
                label: file.label,
              }))}
            />
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            {t("forms.original_preview")}
          </span>
        )}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setFitWidth((value) => !value)}
        >
          {fitWidth ? <Minimize /> : <Maximize />}
          {t(fitWidth ? "forms.fit_page" : "forms.fit_width")}
        </Button>
      </div>
      <PreviewFrame
        key={actualIndex}
        input={preview}
        index={actualIndex}
      />
    </div>
  );
}
