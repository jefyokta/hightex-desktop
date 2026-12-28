export interface EditorClipboard {
  writeText(text: string): Promise<void>;
  writeImage(source: Blob): Promise<void>;
}

export const editorClipboard: EditorClipboard = {
  async writeText(text) {
    await navigator.clipboard.writeText(text);
  },
  async writeImage(source) {
    const png = await convertToPng(source);
    await navigator.clipboard.write([new ClipboardItem({ [png.type]: png })]);
  },
};

async function convertToPng(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") {
    return blob;
  }

  const bitmap = await createImageBitmap(blob);

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;

  const context = canvas.getContext("2d");

  try {
    if (!context) throw new Error("Failed to create canvas context");
    context.drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((png) => {
      if (!png) {
        reject(new Error("Failed to convert image to PNG"));
        return;
      }

      resolve(png);
    }, "image/png");
  });
}
