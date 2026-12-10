import { Engine } from "../engine";
import { formatInTextCitation, formatManual } from "@/utils/citation";
import { CategoryFormat } from "@/document-engine/category";
import { resolveDocumentProfile } from "@/utils/document-profile";
import { Resolver } from "./resolver";
import { BibliographyBuilder } from "../builder/bibliography-builder";
import type { CategoryTemplates } from "@/document-engine/category";

export class CitationResolver implements Resolver {
  async resolve(engine: Engine) {
    const root = engine.root;
    const db = engine.db;

    const nodes = root.querySelectorAll<HTMLAnchorElement>("a[data-cite]");
    const category = engine.config.category;
    const format = category?.format ?? (engine.parser.mode === "single" ? engine.parser.chapter.document.categoryFormat : undefined);
    if (format?.usesCslCitations) {
      await this.resolveCsl(engine, format, category);
      return;
    }
    const references = new Map<string, string>();

    await Promise.all(
      Array.from(nodes).map(async (a) => {
        const id = a.getAttribute("href")?.slice(1);
        const ids = id?.split("|") || [];
        const bibs = (await Promise.all(ids.map((i) => db.cite.get(i)))).filter(
          (cite): cite is CiteRecord => cite !== undefined,
        );
        if (!bibs.length) return;
        for (const rec of bibs) {
          references.set(rec.key, rec.bib);
        }
        const isAuthor = a.hasAttribute("citeA");
        const { inText } = formatInTextCitation(bibs, isAuthor, category?.citation());
        a.textContent = inText;
      }),
    );

    const bib = new BibliographyBuilder().create(Array.from(references.values()), category);
    root.parentElement?.insertBefore(bib, root.nextElementSibling);
  }

  private async resolveCsl(
    engine: Engine,
    format: CategoryFormat,
    category?: CategoryTemplates,
  ) {
    const parent = engine.root.parentElement;
    if (!parent) return;
    const nodes = parent.querySelectorAll<HTMLAnchorElement>("a[data-cite]");
    const authored = new Map<HTMLAnchorElement, CategoryCitationGroup>();
    for (const node of nodes) {
      if (node.dataset.manual === "1") continue;
      const keys = CategoryFormat.citationKeys(node.getAttribute("href")?.slice(1));
      authored.set(node, { keys, narrative: node.hasAttribute("citeA") });
    }
    let groups = Array.from(authored.values());
    if (engine.parser.mode === "single") {
      const { document } = engine.parser.chapter;
      const chapters = new Map(document.chapters.map((chapter) => [chapter.getChapter(), chapter]));
      const data = document.getDocument();
      const order = format.printedChapters({
        document: data,
        profile: resolveDocumentProfile(data),
        print: { inFrame: engine.isInFrame() },
      });
      const content = await Promise.all(order.map((id) => chapters.get(id)?.getContent() ?? []));
      groups = format.citationGroups(content);
    }
    const records = await engine.db.cite.bulkGet([...new Set(groups.flatMap(({ keys }) => keys))]);
    const references = new Map(records.flatMap((entry) => entry ? [[entry.key, entry.bib] as const] : []));
    const result = format.resolveCitations(groups, references);
    if (!result) return;
    for (const node of nodes) {
      if (node.dataset.manual === "1") {
        node.replaceWith(document.createTextNode(formatManual(node.dataset.text ?? "", node.dataset.year ?? "", node.hasAttribute("citeA"))));
        continue;
      }
      const group = authored.get(node)!;
      const tokens = CategoryFormat.resolvedCitation(result, group.keys, group.narrative === true)?.tokens ?? [{ text: "[?]" }];
      node.replaceWith(...tokens.map((token) => {
        if (!token.anchor) return document.createTextNode(token.text);
        const link = document.createElement("a");
        link.href = `#${token.anchor}`;
        link.textContent = token.text;
        return link;
      }));
    }
    parent.insertBefore(new BibliographyBuilder().createCsl(result.bibliography, category), engine.root.nextElementSibling);
  }
}
