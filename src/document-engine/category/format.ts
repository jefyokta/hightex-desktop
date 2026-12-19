import Ajv from "ajv/dist/2020.js";
import schema from "../../../shared/category-format.schema.json";
import type { CategoryArchive } from "./archive";
import { CategoryCslProfileReader } from "./csl-profile";
import { CategoryPresentation } from "./presentation";
import { CategoryPrintContract } from "./print-structure";
import { AjvCategoryContract, type CategoryContract } from "./contract";
import { CategorySettingsContract } from "./settings-contract";
import { CategoryPackageError } from "@/exception/category-package-error";

const ajv = new Ajv({ allErrors: true });
ajv.addSchema(schema);

const formatContract = new AjvCategoryContract(
  ajv.compile<CategoryFormatConfig>({ $ref: `${schema.$id}#/$defs/format` }),
  ajv,
);
const settingsContract = new CategorySettingsContract(
  ajv.compile<Pick<CategoryFormatDefinition, "fields" | "values">>({
    $ref: `${schema.$id}#/$defs/settings`,
  }),
  ajv,
);
const presentationContract = new AjvCategoryContract(
  ajv.compile<CategoryPresentationDefinition>({ $ref: `${schema.$id}#/$defs/presentation` }),
  ajv,
);

export class CategoryFormatReader {
  static fromArchive(pkg: CategoryArchive): CategoryFormatDefinition {
    const { entrypoint } = pkg.manifest;
    if (entrypoint !== "format.json")
      throw new CategoryPackageError("manifest.json", "entrypoint must be format.json");

    const format = this.read(pkg, entrypoint, formatContract);
    const settings = this.read(pkg, format.settings, settingsContract);

    const { chapters, sectionGroups } = new CategoryPrintContract(pkg, format, settings, entrypoint).read();
    const presentation = this.readPresentation(pkg, format, sectionGroups);
    const cslCitation = this.readCitationProfile(pkg, format.citation);

    return {
      keywords: { autoOrder: format.keywords?.autoOrder ?? true },
      category: {
        id: pkg.manifest.categoryId,
        name: format.name,
        variant: format.variant,
        min: format.minimumDocument,
        chapters,
        ...(format.description !== undefined && { description: format.description }),
        ...(format.academicScope && { academicScope: format.academicScope }),
      },
      navigation: format.navigation,
      print: format.print,
      citation: format.citation,
      cslCitation,
      presentation,
      fields: settings.fields,
      values: settings.values,
      archive: pkg,
    };
  }

  private static read<T>(pkg: CategoryArchive, path: string, contract: CategoryContract<T>): T {
    const text = pkg.text(path);
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (cause) {
      throw new CategoryPackageError(path, "invalid JSON", cause);
    }
    return contract.parse(value, path);
  }

  private static readPresentation(
    pkg: CategoryArchive,
    format: CategoryFormatConfig,
    sectionGroups: Parameters<typeof CategoryPresentation.read>[3],
  ) {
    if (!format.presentation) return undefined;
    const source = this.read(pkg, format.presentation, presentationContract);
    return CategoryPresentation.read(pkg, format.presentation, source, sectionGroups);
  }

  private static readCitationProfile(pkg: CategoryArchive, citation: CategoryFormatConfig["citation"]) {
    if ("locale" in citation) return new CategoryCslProfileReader(pkg).read(citation);
    for (const path of [citation.style, ...Object.values(citation.locales)]) pkg.text(path);
    return undefined;
  }
}
