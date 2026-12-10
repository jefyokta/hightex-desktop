import { AbstractENBuilder } from "../builder/abstract-en-builder";
import { AbstractIDBuilder } from "../builder/abstract-id-builder";
import { ForewordBuilder } from "../builder/foreword-builder";
import { PresentationBuilder } from "../builder/presentation-builder";
import { Engine } from "../engine";
import { Resolver } from "./resolver";
import { renderStaticChapter } from "../builder/static-chapter-builder";

export class StaticChapterResolver implements Resolver {
  private builders = [
    new AbstractENBuilder(),
    new AbstractIDBuilder(),
    new ForewordBuilder(),
    new PresentationBuilder(),
  ];
  async resolve(engine: Engine) {
    if (engine.config.parser.mode == "single") {
      return;
    }
    const doc = engine.config.parser.document;
    if (engine.config.categorySlots) {
      for (const [id, slot] of engine.config.categorySlots) await renderStaticChapter(doc, id, slot);
    } else {
      for (const builder of this.builders) await builder.build(doc);
    }
  }
}
