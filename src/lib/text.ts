/**
 * Text normalisation shared by Fingerprints and text matching (Rules, search):
 * lower case, accents stripped, whitespace collapsed and trimmed.
 */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A count of Transactions in words, e.g. "1 Transaction", "28 Transactions". */
export function transactionCountLabel(count: number): string {
  return `${count} Transaction${count === 1 ? '' : 's'}`;
}

/** The items as one phrase: "a", "a and b", "a, b and c". */
export function listed(items: readonly string[]): string {
  const last = items.at(-1) ?? '';
  return items.length < 2 ? last : `${items.slice(0, -1).join(', ')} and ${last}`;
}

/** The text with its first letter in upper case, to start a label: "value" as "Value". */
export function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
