import { diagramViews, requestDiagram } from "@/editor/diagram/request";
import { useReviewPresentation } from "@/editor/review-state";
import { useAppLanguage } from "@/hooks/use-app-language";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Storage } from "@/editor/storage";
import { convertImage } from "@/utils/images-to-webp";
import { editorClipboard } from "@/workspaces/editor/clipboard";
import { createImageResource } from "@/workspaces/editor/images";
import { ImageIsInFigure } from "@/exception/image-is-in-figure";
import type { ChapterControlProps } from "@/editor/chapter/content-node-view";
import {
  Workflow,
  GalleryThumbnails,
  Image as ImageIcon,
  Images,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as RMouseEvent,
  type ChangeEvent,
} from "react";
import { Document } from "@/editor/document";
import { ImageConvertError } from "@/exception/image-convert";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { ApplicationError } from "@/exception/interfaces/application-error";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import { emptyImageSource, MISSING_IMAGE_SOURCE } from "@/document-content/image-fallback";
import { imageWidth } from "@/document-content/image-size";
import { paginationReport } from "@/editor/pagination/report-error";
import { unwrapImageFigure } from "../image-figure/unwrap";

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; resource: ReturnType<typeof createImageResource> }
  | { status: "error"; message: string };

export const ImageComponent: React.FC<ChapterControlProps> = ({
  node,
  updateAttributes,
  deleteNode,
  getPos,
  editor,
  content,
}) => {
  useAppLanguage();
  const dbId = node.attrs["src"] as string | null;
  const preview = useReviewPresentation(editor);
  const asset = dbId && preview?.model.images[dbId];
  const width = imageWidth(node.attrs["width"]);

  const [load, setLoad] = useState<LoadState>({ status: "idle" });

  const image = content.querySelector("img")!;
  const [editableSource, setEditableSource] = useState<string>();
  const edit = useCallback(() => {
    const pos = getPos();
    if (pos !== undefined) void requestDiagram(editor, { pos });
  }, [editor, getPos]);
  const canEditDiagram = !!dbId && dbId === editableSource && !preview && editor.isEditable;
  useEffect(() => {
    if (!canEditDiagram) return;
    diagramViews.set(content, { id: dbId, missing: load.status !== "ready" });
    image.addEventListener("dblclick", edit);
    return () => {
      diagramViews.delete(content);
      image.removeEventListener("dblclick", edit);
    };
  }, [canEditDiagram, dbId, content, image, edit, load.status]);
  const resizing = useRef(false);
  useLayoutEffect(() => {
    let active = true;
    content.dataset.imageStatus = "loading";
    const ready = load.status === "ready";
    const src = !dbId ? emptyImageSource(width) : ready ? load.resource.url : MISSING_IMAGE_SOURCE;
    if (image.getAttribute("src") !== src) image.src = src;
    image.alt = !dbId ? "Gambar kosong" : ready ? "" : "Gambar tidak tersedia";
    const unavailable = () =>
      setLoad({ status: "error", message: "Gambar tidak tersedia" });
    image.addEventListener("error", unavailable);
    if (load.status !== "loading")
      void image.decode().then(
        () => {
          if (active)
            content.dataset.imageStatus =
              !dbId ? "empty" : ready ? "ready" : "missing";
        },
        () => {
          if (active) unavailable();
        },
      );
    return () => {
      active = false;
      image.removeEventListener("error", unavailable);
    };
  }, [content, image, load, dbId, width]);

  useEffect(() => {
    setEditableSource(undefined);
    if (!dbId) {
      setLoad({ status: "idle" });
      return;
    }

    let cancelled = false;
    setLoad({ status: "loading" });

    if (asset) {
      const resource = createImageResource(
        new Blob([new Uint8Array(asset.bytes)], { type: asset.mime }),
      );
      setLoad({ status: "ready", resource });
      return resource.release;
    }
    const assets = Storage.instance.assets;
    const documentId = Document.instance!.id;
    const failed = (err: unknown) => {
      if (!cancelled) {
        setLoad({ status: "error", message: String(err) });
        const report = paginationReport(err, "Memuat gambar editor");
        if (report) throw report;
      }
    };
    // Only this record is observed. Allocate URLs on delivery, so an async read
    // finishing after unsubscribe cannot allocate an unowned URL.
    let current: ReturnType<typeof createImageResource> | undefined;
    const stop = dbId.startsWith("data:")
      ? undefined
      : assets.watchImageRecord(dbId, {
          next: (record) => {
            if (cancelled) return;
            setEditableSource(record?.source ? dbId : undefined);
            const blob = record?.missingVisual ? undefined : record?.blob;
            try {
              const previous = current;
              current = blob ? createImageResource(blob) : undefined;
              if (current) setLoad({ status: "ready", resource: current });
              else
                setLoad({
                  status: "error",
                  message: `Image not found (id: ${dbId})`,
                });
              previous?.release();
            } catch (error) {
              failed(error);
            }
          },
          error: failed,
        });
    if (dbId.startsWith("data:"))
      void convertImage(dbId, documentId)
        .then((newId) => {
          if (!cancelled) updateAttributes({ src: newId });
        })
        .catch(failed);

    return () => {
      cancelled = true;
      stop?.();
      current?.release();
    };
  }, [dbId, editor, updateAttributes, asset]);

  const handleCopy = useCallback(async () => {
    if (load.status !== "ready") return;
    try {
      await editorClipboard.writeImage(load.resource.blob);
      toast.success(t("editor.expandable.citation.copied"));
    } catch (err) {
      console.error("[ImageComponent] copy failed", err);
      throw new ShouldNotified(ApplicationError.normilize(err));
    }
  }, [load]);

  const startResize = useCallback(
    (e: RMouseEvent) => {
      e.preventDefault();
      resizing.current = true;
      const startX = e.clientX;
      const startWidth = image.offsetWidth || width;

      const onMove = (mv: MouseEvent) => {
        if (!resizing.current) return;
        updateAttributes({
          width: Math.max(50, startWidth + mv.clientX - startX),
        });
      };
      const onUp = () => {
        resizing.current = false;
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
    [width, image, updateAttributes],
  );

  const toFigure = useCallback(() => {
    if (node.type.name !== "image") return;
    const pos = getPos();
    if (pos === undefined) return;
    const resolved = editor.state.doc.resolve(pos);
    const parent = resolved.node(resolved.depth);
    if (parent.type.name === "imageFigure") throw new ImageIsInFigure();
    const caption = editor.schema.nodes["figcaption"]?.create(null, []);
    const figure = editor.schema.nodes["imageFigure"]?.create(
      null,
      caption ? [node.copy(node.content), caption] : [node.copy(node.content)],
    );
    if (figure === undefined) return;
    editor.view.dispatch(
      editor.state.tr.replaceWith(pos, pos + node.nodeSize, figure as any),
    );
  }, [node, getPos, editor]);

  const toImage = useCallback(() => {
    const transaction = unwrapImageFigure(editor.state, getPos());
    if (transaction) editor.view.dispatch(transaction);
  }, [getPos, editor]);

  const position = getPos();
  const inFigure =
    position !== undefined &&
    editor.state.doc.resolve(position).parent.type.name === "imageFigure";

  const handleUpload = useCallback(
    async (file: File) => {
      if (editor.isDestroyed || !editor.isEditable || preview || !Document.instance) return;
      const start = getPos();
      if (start === undefined) return;
      const original = editor.state.doc.nodeAt(start);
      if (!original) return;
      const documentId = Document.instance.id;
      try {
        const id = await convertImage(file, documentId);
        const pos = getPos();
        if (pos === undefined || editor.isDestroyed || !editor.isEditable ||
            Document.instance?.id !== documentId || editor.state.doc.nodeAt(pos) !== original) return;
        updateAttributes({ src: id });
      } catch (err) {
        if (err instanceof ImageConvertError) {
          toast.error(err.message);
        } else throw err;
      }
    },
    [editor, getPos, preview, updateAttributes],
  );

  if (preview || !editor.isEditable) return null;

  const picker = (
    <input
      type="file"
      accept="image/*"
      className="sr-only"
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) void handleUpload(file);
        event.target.value = "";
      }}
    />
  );

  if (!dbId) {
    return (
      <div className="relative mx-auto h-full max-w-full" style={{ width }}>
        <label data-empty-image className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-md px-2 pt-16 text-center font-sans text-xs font-medium text-slate-700 hover:bg-slate-400/10 focus-within:ring-2">
          {picker}
          {t("editor.inline.image_choose")}
        </label>
        <div className="absolute right-1 top-1">
          <IconBtn tooltip={t("editor.inline.delete")} variant="danger" onClick={deleteNode}>
            <X className="size-4" />
          </IconBtn>
        </div>
      </div>
    );
  }

  return (
    <>
      {load.status === "ready" ? (
        <ReadyView
          onStartResize={startResize}
          onCopy={handleCopy}
          onToFigure={toFigure}
          onToImage={toImage}
          inFigure={inFigure}
          onEdit={canEditDiagram ? edit : undefined}
          onDeleteNode={deleteNode}
        />
      ) : (
        <>
          <div
            data-editor-ui
            contentEditable={false}
            className="absolute top-2 left-2 flex items-center gap-2 editor-hover-controls"
          >
            {canEditDiagram && <IconBtn tooltip={t("diagram.recover")} onClick={edit}>
              <Workflow className="size-4" />
            </IconBtn>}
            {load.status === "loading" && (
              <Loader2 className="size-4 animate-spin" />
            )}
            <label className="cursor-pointer rounded border border-border bg-popover px-2 py-1 text-sm text-popover-foreground focus-within:ring-2">
              {picker}
              <span className="flex items-center gap-1">
                <Upload className="size-4" />
                {t("editor.inline.image_drop")}
              </span>
            </label>
            <IconBtn
              tooltip={t("editor.inline.delete")}
              variant="danger"
              onClick={deleteNode}
            >
              <X className="size-4" />
            </IconBtn>
          </div>
        </>
      )}
    </>
  );
};

interface ReadyViewProps {
  onStartResize: (e: RMouseEvent) => void;
  onCopy: () => void;
  onToFigure: () => void;
  onToImage: () => void;
  inFigure: boolean;
  onEdit?: () => void;
  onDeleteNode: () => void;
}

const ReadyView: React.FC<ReadyViewProps> = ({
  onStartResize,
  onCopy,
  onToFigure,
  onToImage,
  inFigure,
  onEdit,
  onDeleteNode,
}) => (
  <>
    <span
      data-editor-ui
      contentEditable={false}
      className="absolute top-1/2 right-0 cursor-ew-resize bg-foreground/25 w-1.5 h-6 rounded-sm hidden group-hover:block"
      onMouseDown={onStartResize}
    />
    <div
      data-editor-ui
      contentEditable={false}
      className="absolute top-2 left-2 z-50 flex gap-1 rounded-lg border bg-popover p-1 shadow-sm editor-hover-controls"
    >
      <IconBtn tooltip={t("editor.inline.image_copy")} onClick={onCopy}>
        <Images className="w-4 h-4" />
      </IconBtn>
      {inFigure ? (
        <IconBtn tooltip={t("editor.inline.unwrap_figure")} onClick={onToImage}>
          <ImageIcon className="w-4 h-4" />
        </IconBtn>
      ) : (
        <IconBtn tooltip={t("editor.inline.wrap_figure")} onClick={onToFigure}>
          <GalleryThumbnails className="w-4 h-4" />
        </IconBtn>
      )}
      {onEdit && <IconBtn tooltip={t("diagram.edit")} onClick={onEdit}>
        <Workflow className="size-4" />
      </IconBtn>}
      <IconBtn
        tooltip={t("editor.inline.delete")}
        variant="danger"
        onClick={onDeleteNode}
      >
        <X className="w-4 h-4" />
      </IconBtn>
    </div>
  </>
);

type BtnVariant = "default" | "danger";

const VARIANT_CLS: Record<BtnVariant, string> = {
  default:
    "border-border bg-muted text-foreground hover:bg-accent",
  danger:
    "border-destructive bg-destructive text-white hover:bg-destructive/90",
};

interface IconBtnProps {
  tooltip: string;
  onClick: () => void;
  variant?: BtnVariant;
  children: React.ReactNode;
}

const IconBtn: React.FC<IconBtnProps> = ({
  tooltip,
  onClick,
  variant = "default",
  children,
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={tooltip}
        onMouseDown={event => event.preventDefault()}
        onClick={onClick}
        className={`grid size-7 place-items-center cursor-pointer border rounded-md focus-visible:outline-2 focus-visible:outline-ring ${VARIANT_CLS[variant]}`}
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent>{tooltip}</TooltipContent>
  </Tooltip>
);
