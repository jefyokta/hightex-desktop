import { SchemaWritter } from "./schema/schema-writter";

/** JSON uses v4 for diagram sources and v3 for a category pin alone. */
export class Schema {
  public readonly writter: SchemaWritter;
  constructor(format: ContentFormat = "json") {
    this.writter = new SchemaWritter();
    this.writter.setContentFormat(format);
  }
  createManifest(
    doc: HighTexDocument,
    format: ContentFormat = "json",
    categoryFormat?: CategoryPackageIdentity,
    hasSources = false,
  ): HighTexManifestV2 | HighTexManifestV3 | HighTexManifestV4 {
    const document = {
      id: doc.id,
      title: {
        id: doc.title,
        en: doc.altTitle,
      },
      category: doc.category,
      keywords: {
        id: doc.keywords.indonesian,
        en: doc.keywords.english,
      },
    };
    if (format === "json" && hasSources) {
      const pin = categoryFormat && { resourceVersion: categoryFormat.resourceVersion, digest: categoryFormat.digest };
      return {
        format, schema_version: 4, version: 4,
        document: { ...document, ...(pin && { categoryFormat: pin }) },
      };
    }
    if (format === "json" && categoryFormat) {
      const { resourceVersion, digest } = categoryFormat;
      return {
        format,
        schema_version: 3,
        version: 3,
        document: { ...document, categoryFormat: { resourceVersion, digest } },
      };
    }
    return { format, schema_version: 2, version: 2, document };
  }
}
