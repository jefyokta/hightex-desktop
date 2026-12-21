/// <reference lib="es2021.intl" />

import { isManualCitation } from "@/utils/citation-keys";
import { CiteUtils } from "bibtex.js";
import CSL from "citeproc";

const numericText = /^[0-9\s()[\],.;]+$/u;
export class CategoryCitationProcessor {
  constructor(private readonly profile: CslCitationProfile) {}

  private anchor(key: string) {
    const bytes = new TextEncoder().encode(key);
    const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `hxc-reference-${token}`;
  }

  static keys(value: unknown): string[] {
    return typeof value === "string" ? value.split("|").filter(Boolean) : [];
  }

  static group(keys: readonly string[], narrative = false): string {
    const signature = JSON.stringify([...new Set(keys)]);
    return narrative ? `narrative:${signature}` : signature;
  }

  static groups(chapters: Iterable<readonly HighTexChapter["content"][number][]>, narrative = false) {
    const groups: CategoryCitationGroup[] = [];
    const read = (nodes: readonly HighTexChapter["content"][number][]) => {
      for (const node of nodes) {
        if (node.type === "cite" && !isManualCitation(node.attrs?.manual))
          groups.push({ keys: this.keys(node.attrs?.cite), narrative: narrative && node.attrs?.citeA === true });
        if (node.content) read(node.content);
      }
    };
    for (const chapter of chapters) read(chapter);
    return groups;
  }

  /** CSL assigns labels and orders entries once per document. Links use the stored reference keys. */
  resolve(
    groups: readonly CategoryCitationGroup[],
    references: ReadonlyMap<string, string>,
  ): CslCitationPresentation {
    const { mode, language, locale, fallbackLocale, style } = this.profile;
    const items = new Map<string, { key: string; data: Record<string, unknown> }>();
    for (const key of new Set(groups.flatMap(({ keys }) => keys))) {
      const bib = references.get(key);
      if (!bib) continue;
      try {
        const id = this.anchor(key);
        const data = new CiteUtils(bib).setId(id).getCite();
        if (data?.type) items.set(id, { key, data: { ...data, id } });
      } catch {
        // A damaged reference is handled like a missing record.
      }
    }

    const citations = new Map<string, ResolvedCitation>();
    const groupsById = new Map<string, { ids: string[]; narrative: boolean }>();
    const clusterGroups = new Map<string, string>();
    const clusters: Parameters<InstanceType<typeof CSL.Engine>["rebuildProcessorState"]>[0] = [];
    for (const { keys, narrative } of groups) {
      const author = mode === "author-date-csl" && narrative === true;
      const group = CategoryCitationProcessor.group(keys, author);
      if (citations.has(group)) continue;
      const unique = [...new Set(keys)];
      const ids = unique.filter((key) => items.has(this.anchor(key))).map((key) => this.anchor(key));
      const missing = unique.filter((key) => !items.has(this.anchor(key)));
      citations.set(group, { tokens: ids.length ? [] : [{ text: "[?]" }], missing });
      if (!ids.length) continue;
      groupsById.set(group, { ids, narrative: author });
      for (const cluster of author ? ids.map((id) => [id]) : [ids]) {
        const citationID = String(clusters.length);
        clusterGroups.set(citationID, group);
        clusters.push({
          citationID,
          citationItems: cluster.map((id) => ({ id })),
          properties: { noteIndex: 0, ...(author && { mode: "composite" }) },
        });
      }
    }
    if (!clusters.length) return { mode, citations };

    const engine = new CSL.Engine({
      retrieveLocale: (code) => code.startsWith(language.split("-")[0]) ? locale : fallbackLocale,
      retrieveItem: (id) => ({ ...items.get(id)!.data }),
    }, style, language, true);
    const output = engine.rebuildProcessorState(clusters, "text", []);
    engine.setOutputFormat("html");
    const bibliography = engine.makeBibliography();
    if (!bibliography) throw Error("HXC CSL style requires a bibliography");
    const [{ entry_ids: entryIds, bibstart, bibend }, entries] = bibliography;
    if (mode === "author-date-csl") {
      const conjunction = new Intl.ListFormat(language, { type: "conjunction" });
      const labels = new Map<string, string[]>();
      for (const [clusterId, , text] of output) {
        const group = clusterGroups.get(clusterId)!;
        const parts = labels.get(group) ?? [];
        parts.push(text.trim() === "[CSL STYLE ERROR: reference with no printed form.]" ? "" : text);
        labels.set(group, parts);
      }
      for (const [group, { ids, narrative }] of groupsById) {
        const resolved = citations.get(group)!;
        const parts = labels.get(group) ?? [];
        const text = parts.length === (narrative ? ids.length : 1) && parts.every((part) => part.trim())
          ? (narrative ? conjunction.format(parts) : parts[0])
          : undefined;
        if (text === undefined) resolved.missing.push(...ids.map((id) => items.get(id)!.key));
        resolved.tokens = [{ text: text === undefined ? "[?]" : text + (resolved.missing.length ? ", [?]" : "") }];
      }
      return { mode, citations, bibliography: { html: bibstart + entries.join("") + bibend, anchors: entryIds.map(([id]) => id) } };
    }

    const targetByNumber = new Map<string, string>();
    engine.setOutputFormat("text");
    const anchors = entryIds.map(([id, ...others]) => {
      const label = engine.makeCitationCluster([{ id }]);
      const numbers = label.match(/\d+/g);
      if (others.length || !items.has(id) || !numericText.test(label) ||
          numbers?.length !== 1 || targetByNumber.has(numbers[0]))
        throw Error("HXC numeric style must assign one unique number per reference");
      targetByNumber.set(numbers[0], id);
      return id;
    });
    if (anchors.length !== entries.length || anchors.length !== items.size)
      throw Error("HXC numeric style hid bibliography entries");

    for (const [clusterId, , text] of output) {
      const group = clusterGroups.get(clusterId)!;
      const remaining = new Set(groupsById.get(group)!.ids);
      if (!numericText.test(text)) throw Error("HXC numeric style must display each number separately");
      const tokens = text.split(/(\d+)/).filter(Boolean).map((part): CitationToken => {
        if (!/^\d+$/.test(part)) return { text: part };
        const id = targetByNumber.get(part);
        if (!id || !remaining.delete(id)) throw Error("HXC numeric label does not identify its reference");
        return { text: part, reference: items.get(id)!.key, anchor: id };
      });
      if (remaining.size) throw Error("HXC numeric style omitted inline reference numbers");
      const citation = citations.get(group)!;
      if (citation.missing.length) tokens.push({ text: ", [?]" });
      citation.tokens = tokens;
    }

    return { mode, citations, bibliography: { html: bibstart + entries.join("") + bibend, anchors } };
  }
}
