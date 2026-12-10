import type { CategoryArchive } from "./archive";
import { CategoryStyles } from "./styles";
import { mergeSectionOptions } from "@/utils/section-options";
import { paginationGeometry } from "@/editor/pagination/options";
import type { SectionGroup, SectionOptions } from "@/types/pagination/section-options";
import { CategoryPackageError } from "@/exception/category-package-error";

export class CategoryPresentation {
  private stylesheet = "";

  private constructor(
    readonly definition: CategoryPresentationDefinition,
    readonly digest: string,
  ) {}

  get css(): string {
    return this.stylesheet;
  }

  /** Resolve package defaults, group and section in the same order for every host. */
  sectionOptions(
    group: SectionGroup,
    sectionId: string,
    options?: SectionOptions,
  ) {
    const { defaults, groups, sections } = this.definition;
    let result = options;
    for (const rule of [defaults, groups?.[group], sections?.[sectionId]]) {
      if (rule) {
        const { marginsMm, ...rest } = rule;
        result = mergeSectionOptions(result, { ...rest, margins: marginsMm });
      }
    }
    return result;
  }

  static read(
    pkg: CategoryArchive,
    path: string,
    definition: CategoryPresentationDefinition,
    sectionGroups: ReadonlyMap<string, SectionGroup>,
  ): CategoryPresentation {
    const presentation = new CategoryPresentation(definition, pkg.identity.digest);
    const verifyMargins = (group: SectionGroup, id = "") => {
      try {
        paginationGeometry({ section: presentation.sectionOptions(group, id) });
      } catch (cause) {
        throw new CategoryPackageError(path, `invalid margins for ${id || group}`, cause);
      }
    };
    for (const group of ["introduction", "content", "appendix"] as const) verifyMargins(group);
    for (const id of Object.keys(definition.sections ?? {})) {
      const group = sectionGroups.get(id);
      if (!group) throw new CategoryPackageError(path, `unknown section ${id}`);
      verifyMargins(group, id);
    }
    presentation.stylesheet = CategoryStyles.compile(pkg, path, presentation);
    return presentation;
  }
}
