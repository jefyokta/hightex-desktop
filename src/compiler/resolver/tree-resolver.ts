import { TOABuilder } from "../builder/toa-builder";
import { TocBuilder } from "../builder/toc-builder";
import { TOFBuilder } from "../builder/tof-builder";
import { Engine } from "../engine";
import { Resolver } from "./resolver";

export class TreeResolver implements Resolver {
  async resolve(engine: Engine): Promise<void> {
    if (engine.config.parser.mode === "single") return;
    const parent = engine.root.parentElement!;
    const category = engine.config.category;
    const { figures, tables } = new TOFBuilder().create(category);
    const toa = await new TOABuilder().create(engine);
    const order = category?.format.print.frontMatterOrder;
    if (order) {
      const sections = new Map(engine.config.categoryFrontNodes);
      const indexes = new Map([["tot", tables], ["tof", figures], ["toa", toa]]);
      const toc = TocBuilder.create(engine, (ownHeading) => order.flatMap((id) => {
        if (id === "toc") return [ownHeading];
        const index = indexes.get(id);
        if (index) {
          const anchor = index.querySelector(`#${CSS.escape(id)}`);
          return anchor ? [anchor] : [];
        }
        return [...(sections.get(id)?.querySelectorAll(".introduction h1[id]") ?? [])];
      }));
      indexes.set("toc", toc);
      for (const id of order) {
        const section = indexes.get(id) ?? sections.get(id);
        if (section) parent.insertBefore(section, engine.root);
      }
      return;
    }

    parent.insertBefore(tables, engine.root);
    parent.insertBefore(figures, engine.root);
    parent.insertBefore(toa, engine.root);
    const toc = TocBuilder.create(engine);
    parent.insertBefore(toc, tables);
    if (category) {
      const indexes = { contents: toc, tables, figures, abbreviations: toa };
      for (const { generator } of category.format.print.indexes)
        parent.insertBefore(indexes[generator], engine.root);
    }
  }
}
