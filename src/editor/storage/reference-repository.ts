import { useIPC } from "@/hooks/use-ipc";
import { CiteUtils } from "bibtex.js";
import { HighTexDB } from "./hightex-db";
import { contentAssets } from "@/utils/content-assets";
import { isCitationValid, parseBibtexInput } from "@/utils/citation";
import type { CitationAuthor } from "@/utils/citation-authors";
import {
  bibliographyWithDetails,
  referenceEditValues,
  type ReferenceEditValues,
} from "@/utils/reference-edit";
import { bibEntries } from "@/utils/citation-serialization";
import { t } from "@/utils/lang";
import type { UsageChapter } from "../document/reference-usage";

export interface ReferenceUsage {
  documentId: string;
  title: string;
  chapters: string[];
}

export interface ReferenceImportResult {
  records: CiteRecord[];
  added: number;
  reused: number;
  skipped: number;
  errors: string[];
}

function metadataSignature(citation: CiteUtils) {
  const {
    id: _,
    "citation-key": __,
    _graph: ___,
    ...metadata
  } = citation.getCite();
  return JSON.stringify(metadata, (_key, value) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(
        Object.entries(value).sort(([left], [right]) =>
          left.localeCompare(right),
        ),
      );
    }
    return value;
  });
}

// Compare normalized publication data and preserve distinctions lost by the
// CSL parser (e.g. custom fields). Never infer equivalence from a DOI alone.
function referenceIdentity(bib: string) {
  try {
    const entries = bibEntries(bib);
    if (entries.length === 1) {
      const { type, properties } = entries[0];
      const citation = new CiteUtils(bib);
      const data = citation.getCite();
      const fields = { ...properties };
      // The parsed metadata retains name order and normalizes "Last, First".
      if (data.author?.length) delete fields.author;
      if (data.editor?.length) delete fields.editor;
      for (const [alias, field] of [
        ["year", "date"], ["journal", "journaltitle"], ["address", "location"],
        ["issue", "number"], ["language", "langid"],
      ]) {
        if (alias in fields && !(field in fields)) {
          fields[field] = fields[alias];
          delete fields[alias];
        }
      }
      return JSON.stringify([
        type,
        metadataSignature(citation),
        Object.keys(fields).sort().map((field) => {
          // Different importers escape TeX punctuation differently.
          const value = fields[field].replace(/\\([%&#_$])/g, "$1");
          // BibLaTeX adds braces around capitalized words on edit. Ignore those
          // groups only when the resulting text exactly matches the parsed title.
          if (field === "title" && data.title && value.replace(/[{}]/g, "") === data.title)
            return [field, data.title];
          return [field, value];
        }),
      ]);
    }
  } catch {
    // Old archives can contain unparseable entries. Keep their original bytes.
  }
  return `raw:${bib}`;
}

/** Workspace reference persistence; UI and editor pickers share the same import/delete rules. */
export class ReferenceRepository {
  constructor(private readonly db = HighTexDB.getInstance()) {}

  all() {
    return this.db.getCites();
  }

  async get(keys: readonly string[]): Promise<CiteRecord[]> {
    return (await this.db.cite.bulkGet([...keys])).filter(
      (record): record is CiteRecord => record !== undefined,
    );
  }

  /** The live editor overlays an unsaved chapter on a cached document model.
   * Only this model needs keys beyond the committed chapters. */
  documentRecords(keys: ReadonlySet<string>, liveEditor = false) {
    return liveEditor ? this.db.cite.toArray() : this.get([...keys].sort());
  }

  /** Reserve keys and match the entire batch inside the caller's write transaction. */
  private async store(incoming: readonly CiteRecord[], documentId?: string) {
    const additions: CiteRecord[] = [];
    const records: CiteRecord[] = [];
    if (!incoming.length) return { records, added: 0, reused: 0 };

    const stored = await this.db.cite.toArray();
    const keys = new Set(stored.map(({ key }) => key));
    const byIdentity = new Map<string, CiteRecord>();
    const identities = new Map<string, string>();
    const identity = (bib: string) => {
      const cached = identities.get(bib);
      if (cached) return cached;
      const signature = referenceIdentity(bib);
      identities.set(bib, signature);
      return signature;
    };
    // Dexie reads in primary-key order. Prefer a workspace entry over a legacy
    // document entry and keep the first key within each group.
    for (const record of stored) {
      // Legacy documentId alone does not imply a private source. Ordinary
      // references are shared, but a generated key belongs to its own branch.
      const branch = /^branch_(.+)_cite\d+(?:_\d+)?$/.exec(record.key);
      if (documentId && branch && branch[1] !== documentId) continue;
      const signature = identity(record.bib);
      const existing = byIdentity.get(signature);
      if (!existing || (existing.documentId && !record.documentId))
        byIdentity.set(signature, record);
    }
    for (const input of incoming) {
      const signature = identity(input.bib);
      let record = byIdentity.get(signature);
      if (!record) {
        let key = input.key;
        for (let suffix = 1; keys.has(key); suffix++)
          key = `${input.key}_${suffix}`;
        keys.add(key);
        record = { key, bib: input.bib };
        additions.push(record);
        byIdentity.set(signature, record);
      }
      records.push(record);
    }
    if (additions.length) await this.db.cite.bulkAdd(additions);
    return {
      records,
      added: additions.length,
      reused: records.length - additions.length,
    };
  }

  async importDocument(incoming: readonly CiteRecord[], documentId?: string) {
    return this.db.transaction("rw", this.db.cite, async () => {
      const { records } = await this.store(incoming, documentId);
      const keys = new Map(incoming.map(({ key }, i) => [key, records[i].key]));
      return { keys, records: [...new Set(records)] };
    });
  }

  async importBibtex(content: string): Promise<ReferenceImportResult> {
    const failed = (errors: string[], skipped = 0): ReferenceImportResult =>
      ({ records: [], added: 0, reused: 0, skipped, errors });
    if (!content.trim()) return failed([t("citation.error.no_bibtex_content")]);
    const parsed = parseBibtexInput(content);
    if (parsed.errors.length) return failed(parsed.errors);
    const entries = parsed.entries.filter((entry) => isCitationValid(entry.cite));
    const skipped = parsed.entries.length - entries.length;
    if (!entries.length)
      return failed([t("citation.error.no_valid_citations")], skipped);

    return this.db.transaction("rw", this.db.cite, async () => ({
      ...(await this.store(entries)),
      skipped,
      errors: [],
    }));
  }

  async updateAuthors(citation: CiteUtils, authors: CitationAuthor[]) {
    await this.updateDetails(citation, {
      ...referenceEditValues(citation),
      authors,
    });
  }

  async updateDetails(citation: CiteUtils, values: ReferenceEditValues) {
    await this.db.transaction("rw", this.db.cite, async () => {
      const record = await this.db.cite.get(citation.getId());
      if (!record) throw Error(t("citation.viewer.edit_missing"));
      const current = new CiteUtils(record.bib).setId(record.key);
      if (metadataSignature(current) !== metadataSignature(citation))
        throw Error(t("citation.viewer.edit_conflict"));
      const bib = bibliographyWithDetails(record.bib, current, values);
      if (bib === record.bib) return;
      const next = referenceIdentity(bib);
      if (next !== referenceIdentity(record.bib)) {
        const duplicate = await this.db.cite
          .filter((other) => other.key !== record.key && referenceIdentity(other.bib) === next)
          .first();
        if (duplicate)
          throw Error(t("citation.viewer.edit_duplicate", { key: duplicate.key }));
      }
      await this.db.cite.update(record.key, { bib });
    });
  }

  /** Flush current chapter buffers without committing settings or exporting archives. */
  private async flushEditors() {
    const editor =
      typeof window === "undefined" ? undefined : useIPC("editor").editor;
    if (!editor) return;
    const ids = await this.db.documents.toCollection().primaryKeys();
    await Promise.all(
      ids.map(async (id) => {
        if (await editor.has(id)) await editor.flush(id);
      }),
    );
  }

  async usage(key: string): Promise<ReferenceUsage[]> {
    await this.flushEditors();
    return this.db.transaction(
      "r",
      this.db.documents,
      this.db.chapters,
      async () => {
        const chapters = await this.db.chapters.toArray();
        const documents = new Map(
          (await this.db.documents.toArray()).map((document) => [
            document.id,
            document,
          ]),
        );
        const used = new Map<string, ReferenceUsage>();
        for (const chapter of chapters) {
          if (!contentAssets([chapter]).references.has(key)) continue;
          const separator = chapter.id.indexOf(".");
          const id =
            separator < 0 ? chapter.id : chapter.id.slice(0, separator);
          const usage = used.get(id) ?? {
            documentId: id,
            title: documents.get(id)?.title || id,
            chapters: [],
          };
          usage.chapters.push(chapter.id.slice(id.length + 1));
          used.set(id, usage);
        }
        return [...used.values()];
      },
    );
  }

  /** Read usage for list presentation without flushing editors or changing drafts. */
  async usageChapters(documentId?: string): Promise<UsageChapter[]> {
    return this.db.transaction(
      "r",
      this.db.documents,
      this.db.chapters,
      async () => {
        const documents = new Map(
          (await this.db.documents.toArray()).map((document) => [
            document.id,
            document.title,
          ]),
        );
        const chapters = documentId
          ? await this.db.chapters
              .where("id")
              .startsWith(`${documentId}.`)
              .toArray()
          : await this.db.chapters.toArray();
        return chapters.map((chapter) => {
          const id = chapter.id.split(".")[0];
          return {
            ...chapter,
            documentId: id,
            documentTitle: documents.get(id),
          };
        });
      },
    );
  }

  private async findUnused() {
    const [citations, chapters] = await Promise.all([
      this.db.cite.toArray(),
      this.db.chapters.toArray(),
    ]);
    const used = contentAssets(chapters).references;
    return citations.filter((citation) => !used.has(citation.key));
  }

  async unused() {
    await this.flushEditors();
    return this.db.transaction("r", this.db.cite, this.db.chapters, () =>
      this.findUnused(),
    );
  }

  /** Recheck within the write transaction; protect usage added after the confirmation. */
  async deleteUnused(keys: string[]): Promise<number> {
    await this.flushEditors();
    const candidates = new Set(keys);
    return this.db.transaction(
      "rw",
      this.db.cite,
      this.db.chapters,
      async () => {
        const unused = await this.findUnused();
        const removable = unused
          .filter((citation) => candidates.has(citation.key))
          .map((citation) => citation.key);
        await this.db.cite.bulkDelete(removable);
        return removable.length;
      },
    );
  }
}
