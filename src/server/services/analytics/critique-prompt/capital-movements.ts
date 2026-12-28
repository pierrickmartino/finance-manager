import type { CapitalDirection, CapitalMovementsCard, CapitalSeries } from '@/lib/analytics/cards';
import { intervalLabel } from '@/lib/reporting/interval-label';
import type { CritiqueInput } from '.';
import { comparisonLine, earlierCard, versus } from './earlier';
import { chf, readingInWords, share } from './format';

/**
 * Capital movements in the Critique prompt: each direction's total and Categories with their
 * share, the net, then the amounts per Interval and Category. Every Category is named, those the
 * Card folds into "Other" included. An Interval is as fine as it gets: no Transaction's date, nor
 * its Payee or Bank (ADR-0040). Pinned, it is read over its Card Period and says so. The totals,
 * the Categories and the net are each followed by what they were over the Comparison period, when
 * there is one to compare with; the Intervals are not.
 */

const WHAT_IT_COUNTS =
  'Capital is large one-off movements of wealth, such as a property sale or a pension buy-in. It is neither income nor expense. Transfers between our own Accounts, such as mortgage principal repaid or a 3a contribution, are not in it.';

const HOW_IT_READS =
  "Amounts are shown positive under Money out and Money in, with each part's share of its direction. Money in is never netted against money out; only the net is signed.";

/** Every Category that moved, those the Card folds into "Other" included. */
const categoriesOf = ({ series }: CapitalMovementsCard): CapitalSeries[] =>
  series.flatMap((one) => one.folded ?? [one]);

/**
 * One direction's total, then a line per Category, those that only moved in the Comparison period
 * last, at CHF 0; nothing when no money went that way in either.
 */
function directionLines(
  name: string,
  direction: CapitalDirection,
  card: CapitalMovementsCard,
  earlier: CapitalMovementsCard | null,
): string[] {
  const total = card[direction].value ?? 0;
  const totalBefore = earlier && (earlier[direction].value ?? 0);
  if (!total && !totalBefore) return [];
  const flowsOf = (of: CapitalMovementsCard) =>
    categoriesOf(of).flatMap(({ key, label, [direction]: flow }) =>
      flow ? [{ key, label, ...flow }] : [],
    );
  const now = flowsOf(card);
  const before = earlier && flowsOf(earlier);
  const gone = (before ?? []).filter(({ key }) => !now.some((flow) => flow.key === key));
  const vs = (key: string): string =>
    versus(before && (before.find((flow) => flow.key === key)?.total ?? 0));
  return [
    `${name}: ${chf(total)}${versus(totalBefore)}`,
    ...now.map(
      (flow) => `- ${flow.label}: ${chf(flow.total)} (${share(flow.share)})${vs(flow.key)}`,
    ),
    ...gone.map(({ key, label }) => `- ${label}: ${chf(0)}${vs(key)}`),
    '',
  ];
}

/** A row per Interval and Category with something booked, oldest first. */
function intervalTable(card: CapitalMovementsCard): string[] {
  const { intervals } = card;
  const categories = categoriesOf(card);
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

export async function capitalMovementsSection({
  sections,
  earlier: { capitalMovements },
}: CritiqueInput): Promise<string> {
  const [card, compared] = await Promise.all([sections.capitalMovements, capitalMovements]);
  const earlier = earlierCard(compared);
  const over = card.isPinned
    ? `Card Period: ${readingInWords(card.reading)}, pinned instead of the page's Period.`
    : `Period: ${readingInWords(card.reading)}.`;
  const heading = [`## ${card.name}`, '', over, comparisonLine(compared)];
  const empty = card.isEmpty ? ['No Capital moved.'] : [];
  if (card.isEmpty && (!earlier || earlier.isEmpty)) return [...heading, ...empty].join('\n');

  return [
    ...heading,
    ...empty,
    WHAT_IT_COUNTS,
    HOW_IT_READS,
    '',
    ...directionLines('Money out', 'out', card, earlier),
    ...directionLines('Money in', 'in', card, earlier),
    `Net: ${chf(card.net.value ?? 0)}${versus(earlier && (earlier.net.value ?? 0))}`,
    ...(card.isEmpty
      ? []
      : ['', ...intervalTable(card), '', 'Intervals with no Capital are left out.']),
  ].join('\n');
}
