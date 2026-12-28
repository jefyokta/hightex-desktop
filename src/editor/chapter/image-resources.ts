import { createImageResource } from "@/workspaces/editor/images";
import type { DocumentRenderModel } from "@/types/document-snapshot";
import { toBase64 } from "@/utils/is-base-64";
import { archiveSha256 } from "@/utils/htx/import-model";

/** One immutable input owns one URL per referenced image; views only borrow them. */
export class ChapterImageResources {
  private readonly resources = new Map<string, ReturnType<typeof createImageResource>>();
  private readonly portable = new Map<string, Promise<string | undefined>>();
  private readonly hashes = new Map<string, Promise<string | undefined>>();
  private disposed = false;

  constructor(private readonly images: DocumentRenderModel["images"]) {}

  url(key: string): string | undefined {
    if (this.disposed) throw Error("Chapter image resources are disposed");
    const cached = this.resources.get(key);
    if (cached) return cached.url;
    const asset = this.images[key];
    if (!asset)
      return /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(key)
        ? key
        : undefined;
    const resource = createImageResource(
      new Blob([new Uint8Array(asset.bytes)], { type: asset.mime }),
    );
    this.resources.set(key, resource);
    return resource.url;
  }

  /** Portable resolved bytes can outlive a measuring view, without retaining blob URLs. */
  data(key: string): Promise<string | undefined> {
    if (this.disposed) throw Error("Chapter image resources are disposed");
    let captured = this.portable.get(key);
    if (!captured) {
      const asset = this.images[key];
      captured = asset
        ? toBase64(
            new File([new Uint8Array(asset.bytes)], key, { type: asset.mime }),
          )
        : Promise.resolve(this.url(key));
      this.portable.set(key, captured);
    }
    return captured;
  }

  fingerprint(key: string): Promise<string | undefined> {
    if (this.disposed) throw Error("Chapter image resources are disposed");
    let hash = this.hashes.get(key);
    if (!hash) {
      const asset = this.images[key];
      hash = asset
        ? archiveSha256(asset.bytes).then((value) => `${asset.mime}:${value}`)
        : Promise.resolve(this.url(key));
      this.hashes.set(key, hash);
    }
    return hash;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const resource of this.resources.values()) resource.release();
    this.resources.clear();
    this.portable.clear();
    this.hashes.clear();
  }
}
