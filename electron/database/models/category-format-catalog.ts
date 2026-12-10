import { Model } from "../core/model";
import { table } from "../core/schema";

interface CategoryFormatCatalogRecord {
  id: string;
  data: unknown;
  seedDigest?: string;
}

export class CategoryFormatCatalogModel extends Model<CategoryFormatCatalogRecord> {
  protected primaryKeyType = "TEXT" as const;
  protected static readonly TABLENAME = "category_format_catalogs";
  protected _tableName = CategoryFormatCatalogModel.TABLENAME;

  override get tableName(): string {
    return CategoryFormatCatalogModel.TABLENAME;
  }

  protected schema = {
    data: table.json(),
    seedDigest: table.text().nullable(),
  };

  readInstallerSeed(source: string) {
    if (!/^SELECT CAST\(X'(?:[a-f0-9]{2})+' AS TEXT\) AS payload;\n?$/.test(source))
      throw Error("Invalid installer category seed");
    const record = this.connection.prepare<[], { payload: string }>(source).get();
    if (!record) throw Error("Installer category seed is empty");
    return JSON.parse(record.payload);
  }
}
