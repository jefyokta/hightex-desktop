import { SchemaWritter } from "./schema/schema-writter";

/** Only JSON archives with a pinned category package use manifest v3. */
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
  ): HighTexManifestV2 | HighTexManifestV3 {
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
