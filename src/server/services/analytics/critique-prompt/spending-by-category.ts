import type { RingSlice } from '@/lib/reporting/ring';
import type { AnalyticsView } from '..';
import { SPENDING_BY_CATEGORY } from '../spending-by-category';
import { chf, readingInWords, share } from './format';

/**
 * The Critique prompt's Spending by Category, as its Card shows it: the
 * named Categories largest first, then "Other", each with its amount and share, and
 * under "Other" the Categories it folds, each with its amount; then, set apart
 * and last, the money out still Unclassified; then what was spent in all, and the Unclassified money in it
 * leaves out. Its amounts read as spending,
 * positive, as the Card's do, so a Category whose refunds outweigh its spending reads negative.
 * It is read over its Card Period when pinned, and says so, over the page's Period otherwise.
 */

/** A slice as spending, positive, with its share: "CHF 301 (75.0%)". */
const spent = (slice: RingSlice): string => `${chf(-slice.value)} (${share(slice.share)})`;

/** A named Category's line, or "Other"'s with a line under it for each Category it folds. */
function categoryLines(slice: RingSlice): string[] {
  if (!slice.folded) return [`- ${slice.label}: ${spent(slice)}`];
  const count = slice.folded.length;
  const what = count === 1 ? '1 smaller Category' : `${count} smaller Categories together`;
  return [
    `- ${slice.label}, ${what}: ${spent(slice)}`,
    ...slice.folded.map((part) => `  - ${part.label}: ${chf(-part.value)}`),
  ];
}

export async function spendingByCategorySection({ sections }: AnalyticsView): Promise<string> {
  const card = await sections.spendingByCategory;
  const over = card.isPinned
    ? `Card Period: ${readingInWords(card.reading)}, pinned instead of the page's Period.`
    : `Period: ${readingInWords(card.reading)}.`;
  const heading = [`## ${SPENDING_BY_CATEGORY}`, '', over];
  if (card.isEmpty) return [...heading, 'No spending to break down by Category.'].join('\n');

  const categories = card.slices.filter((slice) => !slice.isUnclassified);
  const unclassified = card.slices.find((slice) => slice.isUnclassified && slice.value !== 0);
  return [
    ...heading,
    "Money spent, shown positive, with each part's share of it.",
    '',
    ...categories.flatMap(categoryLines),
    ...(unclassified ? ['', `Unclassified, not yet given a Category: ${spent(unclassified)}`] : []),
    '',
    `Spent in total: ${card.total.value === null ? 'no FX rate' : chf(-card.total.value)}`,
    ...(card.unclassifiedIn > 0
      ? [`Not counted: ${chf(card.unclassifiedIn)} of Unclassified money in.`]
      : []),
  ].join('\n');
}
