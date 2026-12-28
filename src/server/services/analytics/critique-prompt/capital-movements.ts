import type {
  CapitalDirection,
  CapitalDirectionChanges,
  CapitalMovementsCard,
  CapitalSeries,
} from '@/lib/analytics/cards';
import { intervalLabel } from '@/lib/reporting/interval-label';
import type { AnalyticsView } from '..';
import { chf, comparisonLine, readingInWords, share, withChange } from './format';

/**
 * Capital movements in the Critique prompt: each direction's total and Categories with their
 * share, the net, then the amounts per Interval and Category. Every Category is named, those the
 * Card folds into "Other" included. An Interval is as fine as it gets: no Transaction's date, nor
 * its Payee or Bank (ADR-0040). Pinned, it is read over its Card Period and says so. The totals,
 * the Categories and the net are each followed by their change against the Comparison period, when
 * compared; a Category that only moved then is listed at CHF 0.
 */

const WHAT_IT_COUNTS =
  'Capital is large one-off movements of wealth, such as a property sale or a pension buy-in. It is neither income nor expense. Transfers between our own Accounts, such as mortgage principal repaid or a 3a contribution, are not in it.';

const HOW_IT_READS =
  "Amounts are shown positive under Money out and Money in, with each part's share of its direction. Money in is never netted against money out; only the net is signed.";

/** One direction's total, then a line per Category; nothing when no money went that way, then or now. */
function directionLines(
  name: string,
  total: number | null,
  categories: readonly CapitalSeries[],
  direction: CapitalDirection,
  changes: CapitalDirectionChanges | undefined,
): string[] {
  if (!total && !changes?.gone.parts.length) return [];
  const lines = categories.flatMap(({ key, label, [direction]: flow }) =>
    flow
      ? [`- ${label}: ${chf(flow.total)} (${share(flow.share)})${withChange(changes?.parts[key])}`]
      : [],
  );
  const gone = (changes?.gone.parts ?? []).map(
    ({ label, change }) => `- ${label}: ${chf(0)}${withChange(change)}`,
  );
  return [`${name}: ${chf(total ?? 0)}${withChange(changes?.total)}`, ...lines, ...gone, ''];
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
  const { changes } = card.comparison;
  const heading = [`## ${card.name}`, '', over, comparisonLine(card.comparison)];
  const hasMovedBefore = [changes?.out, changes?.in].some((one) => one?.gone.parts.length);
  if (card.isEmpty && !hasMovedBefore) return [...heading, 'No Capital moved.'].join('\n');

  const categories = card.series.flatMap((series) => series.folded ?? [series]);
  return [
    ...heading,
    ...(card.isEmpty ? ['No Capital moved.'] : []),
    WHAT_IT_COUNTS,
    HOW_IT_READS,
    '',
    ...directionLines('Money out', card.out.value, categories, 'out', changes?.out),
    ...directionLines('Money in', card.in.value, categories, 'in', changes?.in),
    `Net: ${chf(card.net.value ?? 0)}${withChange(changes?.net)}`,
    ...(card.isEmpty
      ? []
      : ['', ...intervalTable(card, categories), '', 'Intervals with no Capital are left out.']),
  ].join('\n');
}
