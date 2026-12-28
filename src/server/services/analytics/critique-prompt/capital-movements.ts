import type { CapitalDirection, CapitalMovementsCard, CapitalSeries } from '@/lib/analytics/cards';
import { intervalLabel } from '@/lib/reporting/interval-label';
import type { AnalyticsView } from '..';
import { chf, readingInWords, share } from './format';

/**
 * Capital movements in the Critique prompt: each direction's total and Categories with their
 * share, the net, then the amounts per Interval and Category. Every Category is named, those the
 * Card folds into "Other" included. An Interval is as fine as it gets: no Transaction's date, nor
 * its Payee or Bank (ADR-0040). Pinned, it is read over its Card Period and says so.
 */

const WHAT_IT_COUNTS =
  'Capital is large one-off movements of wealth, such as a property sale or a pension buy-in. It is neither income nor expense. Transfers between our own Accounts, such as mortgage principal repaid or a 3a contribution, are not in it.';

const HOW_IT_READS =
  "Amounts are shown positive under Money out and Money in, with each part's share of its direction. Money in is never netted against money out; only the net is signed.";

/** One direction's total, then a line per Category; nothing when no money went that way. */
function directionLines(
  name: string,
  total: number | null,
  categories: readonly CapitalSeries[],
  direction: CapitalDirection,
): string[] {
  if (!total) return [];
  const lines = categories.flatMap(({ label, [direction]: flow }) =>
    flow ? [`- ${label}: ${chf(flow.total)} (${share(flow.share)})`] : [],
  );
  return [`${name}: ${chf(total)}`, ...lines, ''];
}

/** A row per Interval and Category with something booked, oldest first. */
function intervalTable(
  { intervals }: CapitalMovementsCard,
  categories: readonly CapitalSeries[],
): string[] {
  const rows = intervals.flatMap((interval, i) =>
    categories.flatMap((category) => {
      const out = category.out?.cells[i]?.value ?? 0;
      const moneyIn = category.in?.cells[i]?.value ?? 0;
      if (out === 0 && moneyIn === 0) return [];
      return [`| ${intervalLabel(interval)} | ${category.label} | ${chf(out)} | ${chf(moneyIn)} |`];
    }),
  );
  return ['| Interval | Category | Money out | Money in |', '| --- | --- | ---: | ---: |', ...rows];
}

export async function capitalMovementsSection({ sections }: AnalyticsView): Promise<string> {
  const card = await sections.capitalMovements;
  const over = card.isPinned
    ? `Card Period: ${readingInWords(card.reading)}, pinned instead of the page's Period.`
    : `Period: ${readingInWords(card.reading)}.`;
  const heading = [`## ${card.name}`, '', over];
  if (card.isEmpty) return [...heading, 'No Capital moved.'].join('\n');

  const categories = card.series.flatMap((series) => series.folded ?? [series]);
  return [
    ...heading,
    WHAT_IT_COUNTS,
    HOW_IT_READS,
    '',
    ...directionLines('Money out', card.out.value, categories, 'out'),
    ...directionLines('Money in', card.in.value, categories, 'in'),
    `Net: ${chf(card.net.value ?? 0)}`,
    '',
    ...intervalTable(card, categories),
    '',
    'Intervals with no Capital are left out.',
  ].join('\n');
}
