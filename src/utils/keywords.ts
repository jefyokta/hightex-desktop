export const keywordLimit = 5;

export function hasKeyword(values: readonly string[], input: string) {
  const normalized = input.trim().toLowerCase();
  return values.some(value => value.trim().toLowerCase() === normalized);
}

export function withKeyword(values: string[], input: string) {
  const keyword = input.trim();
  if (!keyword || values.length >= keywordLimit || hasKeyword(values, keyword)) return values;
  return [...values, keyword];
}
