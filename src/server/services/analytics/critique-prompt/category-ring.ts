import type { Compared, LinkedTotal, RingChanges } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import type { SectionReading } from '..';
import { chf, comparisonLine, readingInWords, share, withChange } from './format';

/**
 * A ring by Category in the Critique prompt, as its Card shows it: the named Categories largest
 * first, then "Other", each with its amount and share, and under "Other" the Categories it folds,
 * each with its amount; then, set apart and last, what is still Unclassified; then the total, and
 * the Unclassified money it leaves out. It is read over its Card Period when pinned, and says so,
 * over the page's Period otherwise. Each amount is followed by its change against the Comparison
 * period, when compared; a Category only that period has is listed at CHF 0, so the changes add up.
 */

/** What a ring's section reads of its Card. */
interface RingCard extends SectionReading {
  name: string;
  isEmpty: boolean;
  slices: RingSlice[];
  total: LinkedTotal;
  comparison: Compared<RingChanges>;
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
  const shown = (minor: number): string => chf(words.isOutflow ? 0 - minor : minor);
  const { changes } = card.comparison;
  const change = (label: string): string => withChange(changes?.parts[label]);
  /** A slice with its share and change: "CHF 301 (75.0%), change CHF +100 (+50.0%)". */
  const figure = (slice: RingSlice): string =>
    `${shown(slice.value)} (${share(slice.share)})${change(slice.label)}`;
  /** A named Category's line, or "Other"'s with a line under it for each Category it folds. */
  const categoryLines = (slice: RingSlice): string[] => {
    if (!slice.folded) return [`- ${slice.label}: ${figure(slice)}`];
    const count = slice.folded.length;
    const what = count === 1 ? '1 smaller Category' : `${count} smaller Categories together`;
    return [
      `- ${slice.label}, ${what}: ${figure(slice)}`,
      ...slice.folded.map((part) => `  - ${part.label}: ${shown(part.value)}${change(part.label)}`),
    ];
  };

  const over = card.isPinned
    ? `Card Period: ${readingInWords(card.reading)}, pinned instead of the page's Period.`
    : `Period: ${readingInWords(card.reading)}.`;
  const heading = [`## ${card.name}`, '', over, comparisonLine(card.comparison)];
  const gone = changes?.gone.parts ?? [];
  const leftOutChange = changes?.leftOut;
  const isNothingToSay = gone.length === 0 && !leftOutChange?.amount;
  if (card.isEmpty && isNothingToSay) return [...heading, words.empty].join('\n');

  const categories = card.slices.filter((slice) => !slice.isUnclassified);
  const unclassified = card.slices.find((slice) => slice.isUnclassified && slice.value !== 0);
  const goneUnclassified = gone.find((part) => part.isUnclassified);
  const { leftOut } = words;
  return [
    ...heading,
    ...(card.isEmpty ? [words.empty] : []),
    `${words.amounts}, with each part's share of it.`,
    '',
    ...categories.flatMap(categoryLines),
    ...gone
      .filter((part) => !part.isUnclassified)
      .map((part) => `- ${part.label}: ${chf(0)}${withChange(part.change)}`),
    ...(unclassified
      ? ['', `Unclassified, not yet given a Category: ${figure(unclassified)}`]
      : []),
    ...(goneUnclassified
      ? [
          '',
          `Unclassified, not yet given a Category: ${chf(0)}${withChange(goneUnclassified.change)}`,
        ]
      : []),
    '',
    `${words.total} in total: ${card.total.value === null ? (changes ? chf(0) : 'no FX rate') : shown(card.total.value)}${withChange(changes?.total)}`,
    ...(leftOut.value > 0 || leftOutChange?.amount
      ? [
          `Not counted: ${chf(leftOut.value)} of Unclassified money ${leftOut.direction}${withChange(leftOutChange)}.`,
        ]
      : []),
  ].join('\n');
}
