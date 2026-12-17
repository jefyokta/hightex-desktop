import { format as formatDateFns } from "date-fns";
import { formatDate, getOrdinalSuffix } from "@/utils/date";
import { name } from "@/utils/name";
import bindingSources from "./binding-sources.json";

const dateSources = new Set([
  "clock.date",
  "document.config.consentDate",
  "document.config.intern.validity",
  "document.config.statementDate",
  "document.config.validityDate",
]);
const dateFormats = new Set([
  "date-id",
  "month-day-en",
  "ordinal-en",
  "year",
]);

export const editableCategorySources = new Set([
  "document.title", "document.altTitle", "document.keywords.english", "document.keywords.indonesian",
  "document.config.consentDate", "document.config.intern.advisor.name", "document.config.intern.advisor.nip",
  "document.config.intern.onsite_at", "document.config.intern.validity", "document.config.kaprodi.name",
  "document.config.kaprodi.nip", "document.config.statementDate", "document.config.validityDate",
  "profile.name", "profile.nim", "profile.advisorName", "profile.advisorNip",
  "profile.secondAdvisor.name", "profile.secondAdvisor.nip", "profile.committee.chair.name",
  "profile.committee.examiner1.name", "profile.committee.examiner2.name",
]);

export class CategoryFieldResolver {
  private static readonly sources = new Set(bindingSources);

  private readonly input;

  constructor(
    private readonly format: Pick<CategoryFormatDefinition, "fields" | "values">,
    data: CategoryDocumentFields,
  ) {
    this.input = {
      ...data,
      category: format.values,
      clock: { date: new Date() },
      print: {
        ...data.print,
        watermarked: data.print.watermarked ?? false,
      },
    };

  }

  static supportsSource(path: string): boolean {
    return this.sources.has(path) || /^category\.[A-Za-z][A-Za-z0-9-]*$/.test(path);
  }

  resolve(): Readonly<Record<string, unknown>> {
    return Object.fromEntries(Object.entries(this.resolveDetails()).map(([key, item]) => [key, item.value]));
  }

  resolveDetails(): Readonly<Record<string, {
    value: unknown;
    source?: string;
    editableSource?: string;
    type: CategoryField["type"];
    editorType: CategoryField["type"];
    format?: CategoryField["format"];
  }>> {
    return Object.fromEntries(Object.entries(this.format.fields).map(([key, field]) => {
      const resolvedSource = field.from.find((path) => {
        const value = this.valueAt(this.input, path);
        return value != null && (field.empty !== "missing" || value !== "");
      });
      // Keep an editable binding for empty fields too. Otherwise an unset
      // document value renders as a blank placeholder with no source metadata,
      // so the editor cannot open its field popover to fill it in.
      const source = resolvedSource ?? field.from[0];
      // A live clock fallback can supply a display value while a saved
      // document date is still empty. Keep the writable source available to
      // the editor so the user can set that document date from the template.
      const editableSource = field.from.find((path) => editableCategorySources.has(path));
      const raw = resolvedSource
        ? this.valueAt(this.input, resolvedSource)
        : field.default;
      const editorType = field.type === "date" || raw instanceof Date ||
        (source && dateSources.has(source)) ||
        (field.format && dateFormats.has(field.format))
        ? "date"
        : typeof raw === "boolean"
          ? "boolean"
          : Array.isArray(raw)
            ? "text-list"
            : field.type;
      return [key, { value: this.fieldValue(field, raw), source, editableSource, type: field.type, editorType, format: field.format }];
    }));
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

  private fieldValue(field: CategoryField, value?: unknown) {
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
