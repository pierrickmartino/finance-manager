import type { LinkedTotal } from '@/lib/analytics/cards';
import type { RingSlice } from '@/lib/reporting/ring';
import type { SectionReading } from '..';
import { comparisonLine, earlierCard, versus, type Earlier } from './earlier';
import { chf, readingInWords, share } from './format';

/**
 * A ring by Category in the Critique prompt, as its Card shows it: the named Categories largest
 * first, then "Other", each with its amount and share, and under "Other" the Categories it folds,
 * each with its amount; then, set apart and last, what is still Unclassified; then the total, and
 * the Unclassified money it leaves out. It is read over its Card Period when pinned, and says so,
 * over the page's Period otherwise. Each amount is followed by the same one over the Comparison
 * period, when there is one to compare with, and a Category only that one has is listed at CHF 0, so
 * both stretches add up to their totals.
 */

/** A ring's figures, over either stretch. */
interface RingFigures {
  isEmpty: boolean;
  unconvertedCount: number;
  slices: RingSlice[];
  total: LinkedTotal;
}

/** What a ring's section reads of its Card. */
interface RingCard extends RingFigures, SectionReading {
  name: string;
}

interface RingWords<Ring> {
  /** Said when there is nothing to break down. */
  empty: string;
  /** What the amounts are. */
  amounts: string;
  /** What names the total. */
  total: string;
  /** The Unclassified money a ring leaves out, positive, and which way it went. */
  leftOut: { value: (ring: Ring) => number; direction: 'in' | 'out' };
  /** Its amounts are booked negative, and shown positive as the Card's are. */
  isOutflow?: boolean;
}

/** Each Category's amount by its label, those "Other" folds included. */
function amountsByLabel({ slices }: RingFigures): Map<string, number> {
  const parts = slices.flatMap((slice) => (slice.isUnclassified ? [] : (slice.folded ?? [slice])));
  return new Map(parts.map(({ label, value }) => [label, value]));
}

const unclassifiedOf = ({ slices }: RingFigures): RingSlice | undefined =>
  slices.find((slice) => slice.isUnclassified && slice.value !== 0);

/** The Categories' lines, then those of the Categories only the Comparison period has. */
function categoryLines(
  card: RingFigures,
  earlier: RingFigures | null,
  signed: (minor: number) => number,
): string[] {
  const before = earlier && amountsByLabel(earlier);
  const now = amountsByLabel(card);
  /** What some Categories were together over the Comparison period. */
  const vs = (labels: readonly string[]): string =>
    versus(before && signed(labels.reduce((total, label) => total + (before.get(label) ?? 0), 0)));
  const lines = card.slices.flatMap(({ label, value, share: part, folded, isUnclassified }) => {
    if (isUnclassified) return [];
    const figure = `${chf(signed(value))} (${share(part)})`;
    if (!folded) return [`- ${label}: ${figure}${vs([label])}`];
    const count = folded.length;
    const what = count === 1 ? '1 smaller Category' : `${count} smaller Categories together`;
    return [
      `- ${label}, ${what}: ${figure}${vs(folded.map((inner) => inner.label))}`,
      ...folded.map(
        (inner) => `  - ${inner.label}: ${chf(signed(inner.value))}${vs([inner.label])}`,
      ),
    ];
  });
  const gone = [...(before ?? [])].filter(([label, value]) => value !== 0 && !now.has(label));
  return [...lines, ...gone.map(([label]) => `- ${label}: ${chf(0)}${vs([label])}`)];
}

export function categoryRingSection<Ring extends RingFigures>(
  card: Ring & RingCard,
  compared: Earlier<Ring>,
  words: RingWords<Ring>,
): string {
  const earlier = earlierCard(compared);
  /** An amount as the Card shows it; a zero never becomes -0. */
  const signed = (minor: number): number => (words.isOutflow ? 0 - minor : minor);
  const totalOf = ({ total, unconvertedCount }: RingFigures): string =>
    total.value === null && unconvertedCount > 0 ? 'no FX rate' : chf(signed(total.value ?? 0));

  const over = card.isPinned
    ? `Card Period: ${readingInWords(card.reading)}, pinned instead of the page's Period.`
    : `Period: ${readingInWords(card.reading)}.`;
  const heading = [`## ${card.name}`, '', over, comparisonLine(compared)];
  const empty = card.isEmpty ? [words.empty] : [];
  if (card.isEmpty && (!earlier || earlier.isEmpty)) return [...heading, ...empty].join('\n');

  const categories = categoryLines(card, earlier, signed);
  const unclassified = unclassifiedOf(card);
  const unclassifiedBefore = earlier && (unclassifiedOf(earlier)?.value ?? 0);
  const unclassifiedShare = unclassified ? ` (${share(unclassified.share)})` : '';
  const leftOut = words.leftOut.value(card);
  const leftOutBefore = earlier && words.leftOut.value(earlier);
  return [
    ...heading,
    ...empty,
    `${words.amounts}, with each part's share of it.`,
    '',
    ...categories,
    ...(unclassified || unclassifiedBefore
      ? [
          '',
          `Unclassified, not yet given a Category: ${chf(signed(unclassified?.value ?? 0))}${unclassifiedShare}${versus(unclassifiedBefore && signed(unclassifiedBefore))}`,
        ]
      : []),
    '',
    `${words.total} in total: ${totalOf(card)}${earlier ? `, vs ${totalOf(earlier)}` : ''}`,
    ...(leftOut > 0 || (leftOutBefore ?? 0) > 0
      ? [
          `Not counted: ${chf(leftOut)} of Unclassified money ${words.leftOut.direction}${versus(leftOutBefore)}.`,
        ]
      : []),
  ].join('\n');
}
