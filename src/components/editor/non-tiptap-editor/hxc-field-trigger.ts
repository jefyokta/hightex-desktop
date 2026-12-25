import { editableCategorySources, keywordLanguage } from "@/document-engine/category/fields";
import { t, type LocaleKey } from "@/utils/lang";

export type EditableDocumentField = {
  anchor: HTMLElement;
  source: string;
  type: CategoryField["type"];
};

const labels: Record<string, LocaleKey> = {
  "document.category": "dashboard.category",
  "document.title": "dashboard.document_title",
  "document.altTitle": "dashboard.alt_title",
  "document.keywords.english": "dashboard.keywords_en",
  "document.keywords.indonesian": "dashboard.keywords_id",
  "document.config.consentDate": "editor.expandable.setting.consent_date",
  "document.config.defenseDate": "editor.expandable.setting.defense_date",
  "document.config.statementDate": "editor.expandable.setting.statement_date",
  "document.config.validityDate": "editor.expandable.setting.validity_date",
  "document.config.intern.advisor.name": "editor.expandable.setting.internship_advisor_name",
  "document.config.intern.advisor.nip": "editor.expandable.setting.internship_advisor_nip",
  "document.config.intern.onsite_at": "editor.expandable.setting.onsite_location",
  "document.config.intern.validity": "editor.expandable.setting.intern_validity_date",
  "document.config.kaprodi.name": "editor.expandable.setting.kaprodi_name",
  "document.config.kaprodi.nip": "editor.expandable.setting.kaprodi_nip",
  "document.config.dekan.name": "editor.expandable.setting.dekan_name",
  "document.config.dekan.nip": "editor.expandable.setting.dekan_nip",
  "profile.committee": "document_profile.committee_title",
  "profile.cv": "submission_review.cv",
  "profile.name": "settings.profile.name.label",
  "profile.nim": "settings.profile.nim.label",
  "profile.advisorName": "settings.profile.advisor.name.label",
  "profile.advisorNip": "settings.profile.advisor.nip.label",
  "profile.secondAdvisor.name": "settings.profile.second_advisor.name.label",
  "profile.secondAdvisor.nip": "settings.profile.second_advisor.nip.label",
  "profile.committee.chair.name": "editor.expandable.setting.leaded_by",
  "profile.committee.examiner1.name": "editor.expandable.setting.primary_examiner_name",
  "profile.committee.examiner2.name": "editor.expandable.setting.secondary_examiner_name",
};

export function fieldLabel(source: string, fallback?: string) {
  return labels[source] ? t(labels[source]) : fallback ?? t("editor.expandable.setting.details");
}

function bind(anchor: HTMLElement, source: string, type: string) {
  anchor.dataset.editorField = source;
  anchor.dataset.editorFieldType = type;
  anchor.tabIndex = 0;
  anchor.setAttribute("role", "button");
  anchor.setAttribute("aria-haspopup", "dialog");
  anchor.title = fieldLabel(source);
  anchor.setAttribute("aria-label", anchor.title);
  if (keywordLanguage(source)) anchor.classList.add("abstract-keyword-trigger");
}

// The row label and the nested keyword slot form one keyboard and pointer target.
export function prepareFieldTriggers(root: HTMLElement) {
  const selector = "[data-hxc-field][data-hxc-source]";
  for (const row of root.querySelectorAll<HTMLElement>("[data-abstract-keywords]")) {
    const fields = Array.from(row.querySelectorAll<HTMLElement>(selector));
    if (row.matches(selector)) fields.push(row);
    const sources = new Set(fields.map(field => field.dataset.hxcSource!));
    const [source] = sources;
    if (sources.size === 1 && keywordLanguage(source)) {
      bind(row, source, "text-list");
    } else if (!sources.size) {
      const language = row.dataset.abstractKeywords;
      if (language === "english" || language === "indonesian")
        bind(row, `document.keywords.${language}`, "text-list");
    }
  }
  for (const field of root.querySelectorAll<HTMLElement>(selector)) {
    const source = field.dataset.hxcSource!;
    if (!editableCategorySources.has(source) || field.parentElement?.closest("[data-editor-field]")) continue;
    bind(field, source, field.dataset.hxcType ?? "text");
  }
}

export function fieldAt(target: EventTarget | null): EditableDocumentField | undefined {
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  const anchor = element?.closest<HTMLElement>("[data-editor-field]");
  const source = anchor?.dataset.editorField;
  if (!anchor || !source || !editableCategorySources.has(source)) return;
  return { anchor, source, type: anchor.dataset.editorFieldType as CategoryField["type"] };
}
