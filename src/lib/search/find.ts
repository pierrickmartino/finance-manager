/** Matching typed words against names, in the browser, for the app's search. */

interface Named {
  name: string;
  detail: string | null;
}

/** Without accents or case, so "regie" finds "Régie". */
const normalize = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** 0 when the name starts with the word, 1 when it holds it, 2 when only the detail does. */
function rankOf(entry: Named, word: string): number {
  const name = normalize(entry.name);
  if (name.startsWith(word)) return 0;
  return name.includes(word) ? 1 : 2;
}

/**
 * The entries whose name and detail hold every word of `query`, those whose name starts with it
 * first, otherwise in the order given. All of them for a blank query.
 */
export function findNamed<T extends Named>(entries: readonly T[], query: string): T[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const [first] = words;
  if (first === undefined) return [...entries];
  return entries
    .filter((entry) => {
      const text = normalize(`${entry.name} ${entry.detail ?? ''}`);
      return words.every((word) => text.includes(word));
    })
    .toSorted((a, b) => rankOf(a, first) - rankOf(b, first));
}
