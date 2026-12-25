// Calendar days must survive a trip between machines in different time zones.
export function calendarDay(value: unknown): string | null {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) return null;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${String(value.getFullYear()).padStart(4, "0")}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function readCalendarDay(value: unknown): Date | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
  const date = new Date(`${value}T00:00:00`);
  return calendarDay(date) === value ? date : undefined;
}

function archiveDate(value: unknown): Date | undefined {
  if (value instanceof Date) return value;
  if (typeof value !== "string" || !value) return;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return readCalendarDay(value);
  // Legacy archives stored timestamps with a time zone.
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : undefined;
}

/** Only an old document without a separate field shares the statement date. */
export const displayedDefenseDate = (config: HighTexConfig) =>
  config.defenseDate === undefined ? config.statementDate : config.defenseDate ?? undefined;

export function restoreConfigDates(config: HighTexConfig) {
  config.consentDate = archiveDate(config.consentDate);
  config.statementDate = archiveDate(config.statementDate);
  config.validityDate = archiveDate(config.validityDate);
  if (config.defenseDate !== undefined)
    config.defenseDate = archiveDate(config.defenseDate) ?? null;
  if (config.intern) {
    const value = config.intern.validity;
    const date = value ? new Date(value) : undefined;
    config.intern.validity = date && Number.isFinite(date.getTime()) ? date : undefined;
  }
}

export function portableConfig(config: HighTexConfig) {
  if (config.intern || config.defenseDate === undefined) return config;
  return {
    ...config,
    consentDate: calendarDay(config.consentDate),
    defenseDate: calendarDay(config.defenseDate),
    statementDate: calendarDay(config.statementDate),
    validityDate: calendarDay(config.validityDate),
  };
}

export function thesisDatesFromArchive(config: Record<string, unknown>) {
  return {
    consent_date: calendarDay(archiveDate(config.consentDate)),
    defense_date: calendarDay(archiveDate(config.defenseDate)),
    validity_date: calendarDay(archiveDate(config.validityDate)),
    statement_date: calendarDay(archiveDate(config.statementDate)),
  };
}
