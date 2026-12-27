import { ReferenceRepository } from "@/editor/storage/reference-repository";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { parseBibtexInput, isCitationValid } from "@/utils/citation";
import { toWebPBlob } from "@/utils/images-to-webp";
import { sha256Bytes } from "@/utils/sha256";
import { contentAssets } from "@/utils/content-assets";
import type { WritingSnapshot } from "@/editor/htx";
import type { JSONContent } from "@tiptap/core";
import { replaceCitationKeys } from "@/editor/extensions/citation/repair";
import { isManualCitation } from "@/utils/citation-keys";

export class DraftResources {
  saved = { images: 0, references: 0 };
  readonly references = new Map<string, CiteRecord>();
  readonly images = new Map<string, ImageRecord>();

  stageReferences(input: string, data: WritingSnapshot) {
    const { errors, entries } = parseBibtexInput(input);
    if (errors.length || !entries.length || entries.some(entry => !isCitationValid(entry.cite)))
      throw Error(errors.join("\n") || "Expected valid BibTeX with title, author and year");
    const keys = entries.map(entry => entry.key);
    if (this.references.size + keys.length > 100 || new Set(keys).size !== keys.length ||
        keys.some(key => key.includes("|") || this.references.has(key) || data.snapshot.cites.some(c => c.key === key)))
      throw Error("Too many or duplicate references");
    for (const { key, bib } of entries) this.references.set(key, { key, bib });
    return keys;
  }

  async stageImage(name: string, base64: string, data: WritingSnapshot) {
    if (this.images.size >= 10 || this.images.has(name) || data.snapshot.images.some(i => i.id === name))
      throw Error("Too many images or duplicate image name");
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const header = String.fromCharCode(...bytes.slice(0, 12));
    const type = header.startsWith("\x89PNG\r\n\x1a\n") ? "image/png" :
      header.startsWith("\xff\xd8\xff") ? "image/jpeg" :
      /^RIFF....WEBP/s.test(header) ? "image/webp" : undefined;
    if (!type) throw Error("Expected PNG, JPEG or WebP bytes");
    const blob = await toWebPBlob(new Blob([bytes], { type }));
    const id = await sha256Bytes(new Uint8Array(await blob.arrayBuffer()));
    this.images.set(name, { id, blob, documentId: data.chapter.getDocumentId(), createdAt: Date.now() });
  }

  overlay({ snapshot }: Pick<WritingSnapshot, "snapshot">) {
    const images = new Map(snapshot.images.map(({ id }) => [id, id]));
    for (const [name, record] of this.images) {
      images.set(name, record.id);
      snapshot.images.push(record);
    }
    snapshot.cites.push(...this.references.values());
    return images;
  }

  async commit(content: JSONContent[], chapterId: string, documentId: string, current: () => boolean, isolate = false) {
    if (!this.images.size && !this.references.size) return content;
    const used = contentAssets([{ id: chapterId, content }]);
    const db = HighTexDB.getInstance();
    const references = [...this.references.values()].filter(c => used.references.has(c.key));
    const nodes = structuredClone(content);
    await db.transaction("rw", db.cite, db.images, async () => {
      let images = 0;
      for (const record of this.images.values()) {
        if (!used.images.has(record.id) || await db.images.get(record.id)) continue;
        await db.images.add(record);
        images++;
      }
      const { keys, added } = await new ReferenceRepository(db).importDocument(references, documentId, isolate);
      this.saved = { images, references: added };
      const visit = (node: JSONContent) => {
        if (node.type === "cite" && node.attrs && !isManualCitation(node.attrs.manual))
          node.attrs.cite = replaceCitationKeys(node.attrs.cite.split("|"), keys);
        node.content?.forEach(visit);
      };
      nodes.forEach(visit);
      if (!current()) throw Error("Draft changed");
    });
    return nodes;
  }
}
