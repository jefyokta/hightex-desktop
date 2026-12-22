/** Inline comparison presentation; bounded LCS keeps long paragraphs responsive. */
export type DiffSegment = { type: "same" | "added" | "removed"; text: string };

export function tokenize(text: string) {
  return text.match(/[\p{L}\p{N}\p{M}_]+|\s+|[^\s\p{L}\p{N}\p{M}_]/gu) ?? [];
}

type Match = [number, number];

/** Find a shared phrase close to the midpoint. Prefer the corresponding position
 * for repeated phrases, without storing every possible pair of occurrences. */
function phraseAnchor(a: string[], b: string[], i: number, end: number, j: number, stop: number) {
  const size = 5;
  if (end - i < size || stop - j < size) return;
  const middle = Math.floor((i + end - size) / 2);
  const candidates = new Map<string, number>();
  for (let x = i; x <= end - size; x++) {
    if (!a[x].trim()) continue;
    const phrase = JSON.stringify(a.slice(x, x + size));
    const prev = candidates.get(phrase);
    if (prev === undefined || Math.abs(x - middle) < Math.abs(prev - middle))
      candidates.set(phrase, x);
  }
  let best: Match | undefined, distance = Infinity;
  for (let y = j; y <= stop - size; y++) {
    if (!b[y].trim()) continue;
    const x = candidates.get(JSON.stringify(b.slice(y, y + size)));
    if (x === undefined) continue;
    const score = Math.abs(x - middle) + Math.abs(x - i - (y - j));
    if (score < distance) {
      best = [x, y];
      distance = score;
    }
  }
  return best;
}

/** Ordered matches retain both source offsets, including across formatting runs. */
export function sequenceMatches(a: string[], b: string[], budget = 80_000, phrases = true) {
  const matches: Match[] = [];
  function visit(i: number, end: number, j: number, stop: number, depth: number) {
    while (i < end && j < stop && a[i] === b[j]) matches.push([i++, j++]);
    const limit = end;
    while (end > i && stop > j && a[end - 1] === b[stop - 1]) { end--; stop--; }
    const cells = (end - i) * (stop - j);
    if (cells && cells <= budget) {
      budget -= cells;
      const width = stop - j + 1;
      const matrix = new Uint32Array((end - i + 1) * width);
      for (let x = end - 1; x >= i; x--) {
        for (let y = stop - 1; y >= j; y--) {
          const k = (x - i) * width + y - j;
          matrix[k] = a[x] === b[y] ? matrix[k + width + 1] + 1
            : Math.max(matrix[k + width], matrix[k + 1]);
        }
      }
      let x = i, y = j;
      while (x < end && y < stop) {
        const k = (x - i) * width + y - j;
        if (a[x] === b[y]) matches.push([x++, y++]);
        else if (matrix[k + width] >= matrix[k + 1]) x++;
        else y++;
      }
    } else if (cells && phrases && depth < 12) {
      const anchor = phraseAnchor(a, b, i, end, j, stop);
      if (anchor) {
        const [x, y] = anchor;
        visit(i, x, j, y, depth + 1);
        visit(x, end, y, stop, depth + 1);
      }
    }
    for (; end < limit; end++, stop++) matches.push([end, stop]);
  }
  visit(0, a.length, 0, b.length, 0);
  return matches;
}

export function diffText(beforeText: string, afterText: string): DiffSegment[] {
  const before = tokenize(beforeText), after = tokenize(afterText);
  const segments: DiffSegment[] = [];
  function append(type: DiffSegment["type"], text: string) {
    if (!text) return;
    const previous = segments[segments.length - 1];
    if (previous?.type === type) previous.text += text;
    else segments.push({ type, text });
  }
  let i = 0, j = 0;
  for (const [x, y] of sequenceMatches(before, after)) {
    append("removed", before.slice(i, x).join(""));
    append("added", after.slice(j, y).join(""));
    append("same", before[x]);
    i = x + 1;
    j = y + 1;
  }
  append("removed", before.slice(i).join(""));
  append("added", after.slice(j).join(""));
  return segments;
}
