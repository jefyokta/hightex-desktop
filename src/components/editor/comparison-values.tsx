import { useEffect, useRef } from "react";
import type { DocumentAsset } from "@/types/document-snapshot";
import { ChapterImageResources } from "@/editor/chapter/image-resources";
import { fieldLabel } from "./non-tiptap-editor/hxc-field-trigger";
import { Disclosure } from "@/components/ui/disclosure";
import type { ComparisonViewEntry } from "@/editor/storage/comparison-entries";
import { bibEntries } from "@/utils/citation-serialization";
import { t, type LocaleKey } from "@/utils/lang";
import { textOf } from "@/utils/text-of";

const referenceFields = new Map<string, LocaleKey>([
  ["title", "citation.viewer.field_title"],
  ["type", "citation.viewer.field_type"],
  ["author", "citation.viewer.authors"],
  ["year", "citation.viewer.year"],
  ["journal", "citation.viewer.publication"],
  ["publisher", "citation.viewer.publisher"],
  ["doi", "citation.viewer.doi"],
  ["url", "citation.viewer.url"],
]);

const chapters = new Map<string, LocaleKey>([
  ["id", "editor.inline.abstract_id_link"],
  ["abstract", "editor.inline.abstract_id_link"],
  ["en", "editor.inline.abstract_en_link"],
  ["abstract-en", "editor.inline.abstract_en_link"],
  ["presentation", "sheet.presentation"],
  ["foreword", "sheet.foreword"],
  ["attachment", "sheet.attachment"],
]);

function fieldName(key: string) {
  return key.replace(/^categoryFields\./, "").split(".").map((part) =>
    part.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ")
      .replace(/^./, (char) => char.toUpperCase()),
  ).join(" · ");
}

function reference(value?: string) {
  if (!value) return;
  try {
    return bibEntries(value.replace("{<key>,", "{source,"))[0];
  } catch {
    // The original stored value stays accessible for malformed references.
    return;
  }
}

export function describeComparison({ section, entry }: ComparisonViewEntry, number: number) {
  const group = t(`editor.branches.compare_section.${section}` as LocaleKey);
  const { key } = entry;
  let label: string;
  switch (section) {
    case "chapters": {
      const special = chapters.get(key);
      const name = special ? t(special) : t("editor.branches.compare_chapter", { id: key });
      const heading = [entry.afterNodes, entry.beforeNodes].map((nodes) =>
        textOf(nodes?.find((node) => node.type === "heading" && node.attrs?.level === 1)),
      ).find(Boolean);
      label = heading && heading.toLowerCase() !== name.toLowerCase() ? `${name} · ${heading}` : name;
      break;
    }
    case "images":
      label = t("editor.branches.compare_asset", { number });
      break;
    case "profilePicture":
      label = group;
      break;
    case "references":
      label = reference(entry.after ?? entry.before)?.properties.title ||
        t("editor.branches.compare_reference", { number });
      break;
    case "variables":
    case "aliases":
      label = key;
      break;
    default: {
      const prefix = section === "config" ? "document.config" : section;
      label = fieldLabel(`${prefix}.${key}`, fieldName(key));
    }
  }
  return {
    group: section === "profilePicture" ? t("editor.branches.compare_section.images") : group,
    label,
  };
}

function displayValue(section: string, value: string) {
  const fallback = t("editor.branches.compare_unavailable");
  if (section === "references") {
    const bib = reference(value);
    if (!bib) return fallback;
    return (
      <dl className="space-y-3">
        {Object.entries({ type: bib.type, ...bib.properties }).map(([key, text]) => (
          <div key={key}>
            <dt className="text-xs text-muted-foreground">
              {referenceFields.has(key) ? t(referenceFields.get(key)!) : fieldName(key)}
            </dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (section === "profilePicture") return t("editor.branches.compare_section.profilePicture");
  if (/^(?:[a-f0-9]{64}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(value)) return fallback;
  if (/^\s*[[{]/.test(value)) {
    try {
      const data = JSON.parse(value);
      if (section === "images") return `${data.mime} · ${data.bytes} B`;
      if (Array.isArray(data) && data.every((item) => typeof item === "string"))
        return data.join(", ") || t("editor.branches.compare_empty");
      return fallback;
    } catch {
      // A plain text field may also begin with a bracket.
    }
  }
  if (section === "config" || section === "profile") {
    if (value === "true") return t("editor.branches.compare_enabled");
    if (value === "false") return t("editor.branches.compare_disabled");
  }
  return value || t("editor.branches.compare_empty");
}

function AssetPreview({ asset, label }: { asset: DocumentAsset; label: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const resources = new ChapterImageResources({ preview: asset });
    const target = image.current!;
    target.src = resources.url("preview")!;
    return () => resources.dispose();
  }, [asset]);
  return <img ref={image} alt={label} className="mx-auto mb-3 max-h-64 max-w-full object-contain" />;
}

export function ComparisonValue({ item, side }: {
  item: ComparisonViewEntry & { label: string };
  side: "main" | "branch";
}) {
  const value = side === "main" ? item.entry.before : item.entry.after;
  const asset = item.entry.assets?.[side];
  if (value === undefined)
    return <p className="p-6 text-center text-muted-foreground">{t("editor.branches.compare_empty")}</p>;
  return (
    <div className="m-4 rounded-lg border bg-background p-4 [overflow-wrap:anywhere]">
      {asset && <AssetPreview asset={asset} label={item.label} />}
      <div data-comparison-value className="whitespace-pre-wrap leading-relaxed">
        {displayValue(item.section, value)}
      </div>
      <Disclosure
        className="mt-5 border-t pt-2"
        triggerClassName="text-xs text-muted-foreground"
        label={t("editor.branches.compare_technical")}
      >
        <pre className="mt-2 whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">
          {item.entry.key}{"\n"}{value}
        </pre>
      </Disclosure>
    </div>
  );
}
