import { format as formatDateFns } from "date-fns";
import { formatDate, getOrdinalSuffix } from "@/utils/date";
import { name } from "@/utils/name";
import bindingSources from "./binding-sources.json";

export class CategoryFieldResolver {
  private static readonly sources = new Set(bindingSources);

  private readonly input;

  constructor(
    private readonly format: Pick<CategoryFormatDefinition, "fields" | "values">,
    data: CategoryDocumentFields,
  ) {
    this.input = { ...data, category: format.values, clock: { date: new Date() } };
  }

  static supportsSource(path: string): boolean {
    return this.sources.has(path) || /^category\.[A-Za-z][A-Za-z0-9-]*$/.test(path);
  }

  resolve(): Readonly<Record<string, unknown>> {
    return Object.fromEntries(
      Object.entries(this.format.fields).map(([key, field]) => [key, this.fieldValue(field)]),
    );
  }

  private valueAt(object: unknown, path: string) {
    let value = object;
    for (const key of path.split(".")) {
      if (!value || typeof value !== "object" || !Object.prototype.hasOwnProperty.call(value, key))
        return undefined;
      value = (value as Record<string, unknown>)[key];
    }
    return value;
  }

  private fieldValue(field: CategoryField) {
    const value = field.from.map((path) => this.valueAt(this.input, path))
      .find((item) => item != null && (field.empty !== "missing" || item !== "")) ?? field.default;
    switch (field.format) {
      case "present": return Boolean(value);
      case "name-period": return name(typeof value === "string" ? value : undefined);
      case "date-id": return value instanceof Date ? formatDate(value) : "";
      case "year": return value instanceof Date ? String(value.getFullYear()) : "";
      case "month-day-en": return value instanceof Date ? formatDateFns(value, "MMMM dd") : "";
      case "ordinal-en": return value instanceof Date ? getOrdinalSuffix(formatDateFns(value, "dd")) : "";
      default: return value;
    }
  }
}
