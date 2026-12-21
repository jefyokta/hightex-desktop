/** Older pasted chapters can contain HTML attribute strings instead of booleans. */
export function isManualCitation(value: unknown): boolean {
  return value === true || value === "true";
}

const generatedKey = /^(?:branch|merge|local|cloud)_.+_(?:cite\d+(?:_\d+)?|missing_cite_.*)$/;
const missingPrefix = /^(?:branch|merge|local|cloud)_.+?_missing_cite_/;

/** Keep human-readable keys, but never typeset internal transfer identifiers. */
export function citationKeyLabel(key: string) {
  return generatedKey.test(key) || !key ? "?" : key;
}

/** Only recover a wrapped key from a record carried by the same archive. */
export function importedCitationKey(key: string, keys: ReadonlyMap<string, string>, prefix: string) {
  const mapped = keys.get(key);
  if (mapped !== undefined) return mapped;
  if (!missingPrefix.test(key)) return prefix + "missing_cite_" + encodeURIComponent(key);
  let original = key;
  while (missingPrefix.test(original)) {
    try {
      original = decodeURIComponent(original.replace(missingPrefix, ""));
    } catch {
      break;
    }
    const recovered = keys.get(original);
    if (recovered !== undefined) return recovered;
  }
  // A second import must not recursively prefix the same unresolved source.
  return key;
}
