import { CategoryFieldResolver } from "./fields";
import { AjvCategoryContract } from "./contract";
import { CategoryPackageError } from "@/exception/category-package-error";

type CategorySettings = Pick<CategoryFormatDefinition, "fields" | "values">;

export class CategorySettingsContract extends AjvCategoryContract<CategorySettings> {
  override parse(value: unknown, path: string): CategorySettings {
    const settings = super.parse(value, path);
    for (const [key, field] of Object.entries(settings.fields)) {
      const unsupported = field.from.find((source) => !CategoryFieldResolver.supportsSource(source));
      if (unsupported)
        throw new CategoryPackageError(path, `Field ${key} uses an unsupported binding source: ${unsupported}`);
    }
    return settings;
  }
}
