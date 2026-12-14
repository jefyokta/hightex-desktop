import { useEffect, type RefObject } from "react";

export const PreviewFrame = ({
  src,
  frameKey,
  frameRef,
  zoom,
  layoutIndicator,
  loading,
  onLoad,
  onError,
  title = "Preview",
}: {
  src: string;
  frameKey: string;
  frameRef: RefObject<HTMLIFrameElement>;
  zoom: number;
  layoutIndicator: boolean;
  loading: boolean;
  onLoad?(frame: HTMLIFrameElement): void | Promise<void>;
  onError?(error: unknown): void;
  title?: string;
}) => {
  useEffect(() => {
    const body = frameRef.current?.contentDocument?.body;
    if (!body) return;
    body.classList.toggle("indicator", layoutIndicator);
  }, [layoutIndicator, frameKey, frameRef, loading]);
  return (
    <div className="w-full flex-1 bg-foreground/4 flex flex-col relative overflow-hidden min-h-0">
      {loading && (
        <div className="absolute inset-0 p-6 space-y-3 z-10 bg-background/80 backdrop-blur-sm">
          <div className="h-6 w-1/3 bg-foreground/10 animate-pulse rounded-md" />
          <div className="h-4 w-full bg-foreground/10 animate-pulse rounded-md" />
          <div className="h-4 w-5/6 bg-foreground/10 animate-pulse rounded-md" />
        </div>
      )}
      <iframe
        key={frameKey}
        src={src}
        ref={frameRef}
        title={title}
        className="absolute left-0 top-0 border-0 bg-white"
        // Keep scaling outside the document so pagination measures at 100%.
        style={{
          width: `${10000 / zoom}%`,
          height: `${10000 / zoom}%`,
          transform: `scale(${zoom / 100})`,
          transformOrigin: "top left",
        }}
        onLoad={(event) => {
          const frame = event.currentTarget;
          const win = frame.contentWindow;
          if (!win) return;
          const doc = win.document;
          doc.body.style.background = "white";
          doc.body.classList.add("preview");
          doc.body.classList.toggle("indicator", layoutIndicator);
          doc.body.style.transformOrigin = "center";
          void Promise.resolve(onLoad?.(frame)).catch((error) =>
            onError?.(error),
          );
        }}
      />
    </div>
  );
};
