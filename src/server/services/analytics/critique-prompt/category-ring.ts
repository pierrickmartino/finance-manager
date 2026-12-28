import type { LinkedTotal } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import type { SectionReading } from '..';
import { chf, readingInWords, share } from './format';

/**
 * A ring by Category in the Critique prompt, as its Card shows it: the named Categories largest
 * first, then "Other", each with its amount and share, and under "Other" the Categories it folds,
 * each with its amount; then, set apart and last, what is still Unclassified; then the total, and
 * the Unclassified money it leaves out. It is read over its Card Period when pinned, and says so,
 * over the page's Period otherwise.
 */

/** What a ring's section reads of its Card. */
interface RingCard extends SectionReading {
  name: string;
  isEmpty: boolean;
  slices: RingSlice[];
  total: LinkedTotal;
}

interface RingWords {
  /** Said when there is nothing to break down. */
  empty: string;
  /** What the amounts are. */
  amounts: string;
  /** What names the total. */
  total: string;
  /** The Unclassified money left out, positive, and which way it went. */
  leftOut: { value: number; direction: 'in' | 'out' };
  /** Its amounts are booked negative, and shown positive as the Card's are. */
  isOutflow?: boolean;
}

export function categoryRingSection(card: RingCard, words: RingWords): string {
  const shown = (minor: number): string => chf(words.isOutflow ? -minor : minor);
  /** A slice with its share: "CHF 301 (75.0%)". */
  const figure = (slice: RingSlice): string => `${shown(slice.value)} (${share(slice.share)})`;
  /** A named Category's line, or "Other"'s with a line under it for each Category it folds. */
  const categoryLines = (slice: RingSlice): string[] => {
    if (!slice.folded) return [`- ${slice.label}: ${figure(slice)}`];
    const count = slice.folded.length;
    const what = count === 1 ? '1 smaller Category' : `${count} smaller Categories together`;
    return [
      `- ${slice.label}, ${what}: ${figure(slice)}`,
      ...slice.folded.map((part) => `  - ${part.label}: ${shown(part.value)}`),
    ];
  };

  const over = card.isPinned
    ? `Card Period: ${readingInWords(card.reading)}, pinned instead of the page's Period.`
    : `Period: ${readingInWords(card.reading)}.`;
  const heading = [`## ${card.name}`, '', over];
  if (card.isEmpty) return [...heading, words.empty].join('\n');

  const categories = card.slices.filter((slice) => !slice.isUnclassified);
  const unclassified = card.slices.find((slice) => slice.isUnclassified && slice.value !== 0);
  const { leftOut } = words;
  return [
    ...heading,
    `${words.amounts}, with each part's share of it.`,
    '',
    ...categories.flatMap(categoryLines),
    ...(unclassified
      ? ['', `Unclassified, not yet given a Category: ${figure(unclassified)}`]
      : []),
    '',
    `${words.total} in total: ${card.total.value === null ? 'no FX rate' : shown(card.total.value)}`,
    ...(leftOut.value > 0
      ? [`Not counted: ${chf(leftOut.value)} of Unclassified money ${leftOut.direction}.`]
      : []),
  ].join('\n');
}
