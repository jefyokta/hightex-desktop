import { expect, test } from "bun:test";
import { strFromU8 } from "fflate";
import { dates, sheets } from "./helpers/thesis-dates";
import { CategoryFieldResolver } from "../src/document-engine/category/fields";
import { SchemaWritter } from "../src/utils/htx/schema/schema-writter";
import {
  calendarDay, readCalendarDay, restoreConfigDates, thesisDatesFromArchive,
} from "../src/utils/thesis-dates";

test("four independent dates reach the printable sheets and both abstract bindings", () => {
  const html = sheets(dates);
  expect(html).toContain("01 Januari 2026");
  expect(html.match(/05 Januari 2026/g)).toHaveLength(1);
  expect(html.match(/03 Januari 2026/g)).toHaveLength(2);
  expect(html).toContain("January 03<sup>rd</sup> 2026");
  expect(html.match(/07 Januari 2026/g)).toHaveLength(1);
  expect(html.match(/data-hxc-source="document.config.defenseDate"/g)).toHaveLength(2);
  expect(sheets({ statementDate: dates.statementDate })).toContain("January 07<sup>th</sup>");
  expect(sheets({ ...dates, defenseDate: null })).not.toContain("January 07");
  expect(sheets({ validityDate: dates.validityDate }).match(/05 Januari 2026/g)).toHaveLength(2);
  expect(sheets({ defenseDate: null })).not.toMatch(/\d{2} [A-Z][a-z]+ \d{4}/);
});

test("HXC defense bindings are editable, preserve legacy display and respect explicit blank", () => {
  const resolve = (config: HighTexConfig) => new CategoryFieldResolver({
    fields: {
      sidang: { type: "text", format: "date-id", from: ["document.config.defenseDate"] },
      exam: { type: "text", format: "month-day-en", from: ["document.config.defenseDate"] },
      statement: { type: "text", format: "date-id", from: ["document.config.statementDate"] },
    },
    values: {}, keywords: { autoOrder: false },
  }, { document: { config }, print: { inFrame: false } } as CategoryDocumentFields).resolveDetails();
  expect(resolve(dates).sidang).toMatchObject({
    editableSource: "document.config.defenseDate", editorType: "date", value: "03 Januari 2026",
  });
  expect(resolve(dates).exam.value).toBe("January 03");
  expect(resolve(dates).statement.value).toBe("07 Januari 2026");
  expect(resolve({ statementDate: dates.statementDate }).sidang.value).toBe("07 Januari 2026");
  expect(resolve({ ...dates, defenseDate: null }).sidang.value).toBe("");
});

test("archive calendar days survive local midnight and never promote the legacy fallback to metadata", () => {
  const writer = new SchemaWritter();
  writer.putConfig(dates);
  const raw = JSON.parse(strFromU8(writer.getEntries()["files/config.json"]));
  expect(thesisDatesFromArchive(raw)).toEqual({
    consent_date: "2026-01-01", defense_date: "2026-01-03",
    validity_date: "2026-01-05", statement_date: "2026-01-07",
  });
  restoreConfigDates(raw);
  expect(raw).toEqual(dates);
  expect(thesisDatesFromArchive({ statementDate: "2026-01-01" }).defense_date).toBeNull();
  expect(readCalendarDay("2026-02-29")).toBeUndefined();
  expect(calendarDay(readCalendarDay("2024-02-29"))).toBe("2024-02-29");
});
