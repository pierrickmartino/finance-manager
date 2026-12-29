import type {
  AmountChange,
  CapitalChanges,
  CapitalDirection,
  CapitalDirectionChanges,
  CapitalMovementsCard,
  CapitalSeries,
  CardBase,
  Compared,
  GoneChange,
  GoneChanges,
  IncomeByCategoryCard,
  LinkedTotal,
  RingChanges,
  SpendingByCategoryCard,
  TotalChange,
} from '@/lib/analytics/cards';
import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { DateWriter } from '@/lib/analytics/period';
import { percentOf, type PercentBase } from '@/lib/reporting/percent-of';
import type { RingSlice } from '@/lib/reporting/ring';
import type { ServiceContext } from '../context';
import type { DateSpan } from '../reporting/periods';
import { reportQueryInput } from '../reporting/query';
import { capitalMovements } from './capital-movements';
import { categoryRingFilters } from './category-ring';
import { comparisonPeriod } from './comparison-period';
import type { DataStart } from './data-start';
import { incomeByCategory } from './income-by-category';
import {
  bothStretchesQuery,
  comparesFlows,
  flowsComparisonNote,
  periodChange,
  type BothStretchesFlows,
  type ComparisonWindow,
  type GoodDirection,
} from './key-figure-change';
import { readingOf, type AnalyticsReading } from './reading';
import { spendingByCategory } from './spending-by-category';

/**
 * The changes of Analytics' breakdowns by Category (Income by Category, Spending by Category,
 * Capital movements): each Card is read again over its Comparison period (GLOSSARY) and every
 * amount told against the same one then, as the Card shows it (spending positive). What had money
 * then and none now is kept apart (`gone`), so the changes add up to the total's. A Card is not
 * compared when the Transactions cover too little of the Comparison period (ADR-0032).
 */

/** Said when a stretch's every Transaction lacks an FX rate: its total is unknown, not zero. */
export const NO_FX_RATE_NOTE = 'Not compared: no FX rate';

type Loader<Card> = (ctx: ServiceContext, reading: AnalyticsReading) => Promise<Card>;
type Uncompared<Card> = Omit<Card, 'comparison'>;

/** What a Card's changes are worked out from. */
interface Stretches<Card> {
  now: Card;
  earlier: Card;
  window: ComparisonWindow;
}

/** The reading of a Comparison period, split at the grain of the reading it is compared with. */
function earlierReading(reading: AnalyticsReading, { from, to }: DateSpan): AnalyticsReading {
  return { ...readingOf({ kind: 'custom', from }, to, null, reading.grain), page: reading.page };
}

const isUnknown = ({ isEmpty, unconvertedCount }: CardBase): boolean =>
  isEmpty && unconvertedCount > 0;

/** Reads a Card over its reading and over its Comparison period, and its changes between them. */
async function loadCompared<Card extends CardBase, Changes>(
  ctx: ServiceContext,
  window: ComparisonWindow,
  load: Loader<Card>,
  changesOf: (stretches: Stretches<Card>) => Changes,
): Promise<Card & { comparison: Compared<Changes> }> {
  const { reading, period } = window;
  if (!comparesFlows(window)) {
    const card = await load(ctx, reading);
    return { ...card, comparison: { changes: null, note: flowsComparisonNote(window) } };
  }
  const [now, earlier] = await Promise.all([
    load(ctx, reading),
    load(ctx, earlierReading(reading, period)),
  ]);
  if (isUnknown(now) || isUnknown(earlier))
    return { ...now, comparison: { changes: null, note: NO_FX_RATE_NOTE } };
  return { ...now, comparison: { changes: changesOf({ now, earlier, window }), note: null } };
}

function changeOf(value: number, earlier: number, goodDirection: GoodDirection): AmountChange {
  const amount = value - earlier;
  const isPlain = amount === 0 || goodDirection === 'neither';
  return {
    amount,
    percent: percentOf(amount, earlier),
    isGood: isPlain ? null : amount > 0 === (goodDirection === 'up'),
  };
}

function goneChanges(parts: GoneChange[], goodDirection: GoodDirection): GoneChanges {
  const amount = parts.reduce((sum, { change }) => sum + change.amount, 0);
  // What Unclassified alone comes to is neither good nor bad.
  const isJudged = parts.some(({ isUnclassified }) => !isUnclassified);
  return { parts, change: changeOf(0, 0 - amount, isJudged ? goodDirection : 'neither') };
}

/** A Card's own change, opening the Transactions of both stretches. */
function totalChange(
  window: ComparisonWindow,
  values: readonly [value: number, earlier: number],
  flows: BothStretchesFlows,
  options: { goodDirection: GoodDirection; percentBase?: PercentBase },
): TotalChange {
  const both = reportQueryInput.parse(bothStretchesQuery(window, flows));
  const href = analyticsDrillUrl(window.reading.page, both, { withPeriodSubtotals: true });
  const change = periodChange(window, values, { ...options, href });
  if (!change) throw new Error('A compared Card has no change');
  return change;
}

interface RingFigures {
  slices: RingSlice[];
  total: LinkedTotal;
}

interface RingPart {
  label: string;
  value: number;
  isUnclassified: boolean;
}

/** Every part of a ring by itself, those "Other" folds included, "Other" itself left out. */
const partsOf = ({ slices }: RingFigures): RingPart[] =>
  slices.flatMap(({ label, value, isUnclassified, folded }) =>
    folded
      ? folded.map((part) => ({ ...part, isUnclassified: false }))
      : [{ label, value, isUnclassified }],
  );

interface RingRules<Card> {
  type: 'income' | 'expense';
  goodDirection: GoodDirection;
  /** An amount as booked, as the Card shows it. */
  shown: (minor: number) => number;
  /** The Unclassified money the ring leaves out, positive. */
  leftOut: (card: Card) => number;
}

const ringChanges =
  <Card extends RingFigures>({ type, goodDirection, shown, leftOut }: RingRules<Card>) =>
  ({ now, earlier, window }: Stretches<Card>): RingChanges => {
    const before = new Map(partsOf(earlier).map(({ label, value }) => [label, value]));
    const earlierOf = (labels: readonly string[]): number =>
      labels.reduce((sum, label) => sum + (before.get(label) ?? 0), 0);
    const change = (value: number, then: number, isUnclassified: boolean): AmountChange =>
      changeOf(shown(value), shown(then), isUnclassified ? 'neither' : goodDirection);

    const nowParts = partsOf(now);
    const nowLabels = new Set(nowParts.map(({ label }) => label));
    const partChanges = nowParts.map(
      ({ label, value, isUnclassified }) =>
        [label, change(value, earlierOf([label]), isUnclassified)] as const,
    );
    // "Other" against what the very Categories it folds now were then.
    const otherChanges = now.slices.flatMap(({ label, value, folded }) =>
      folded
        ? [[label, change(value, earlierOf(folded.map((part) => part.label)), false)] as const]
        : [],
    );
    return {
      period: window.period,
      total: totalChange(
        window,
        [shown(now.total.value ?? 0), shown(earlier.total.value ?? 0)],
        { filters: categoryRingFilters(type) },
        { goodDirection },
      ),
      parts: Object.fromEntries([...partChanges, ...otherChanges]),
      gone: goneChanges(
        partsOf(earlier)
          .filter(({ label }) => !nowLabels.has(label))
          .map(({ label, value, isUnclassified }) => ({
            key: label,
            label,
            isUnclassified,
            change: change(0, value, isUnclassified),
          })),
        goodDirection,
      ),
      leftOut: changeOf(leftOut(now), leftOut(earlier), 'neither'),
    };
  };

/** Every Capital Category that moved, those "Other" folds included. */
const categoriesOf = (series: readonly CapitalSeries[]): CapitalSeries[] =>
  series.flatMap((one) => one.folded ?? [one]);

function directionChanges(
  direction: CapitalDirection,
  now: Uncompared<CapitalMovementsCard>,
  earlier: Uncompared<CapitalMovementsCard>,
): CapitalDirectionChanges {
  const totalsOf = (series: readonly CapitalSeries[]): Map<string, number> =>
    new Map(categoriesOf(series).map((one) => [one.key, one[direction]?.total ?? 0]));
  const [nowTotals, before] = [totalsOf(now.series), totalsOf(earlier.series)];
  const parts = [...now.series, ...categoriesOf(now.series)].map((one) => {
    const then = (one.folded ?? [one]).reduce((sum, { key }) => sum + (before.get(key) ?? 0), 0);
    return [one.key, changeOf(one[direction]?.total ?? 0, then, 'neither')] as const;
  });
  const gone: GoneChange[] = categoriesOf(earlier.series)
    .filter(({ key }) => (before.get(key) ?? 0) !== 0 && !nowTotals.get(key))
    .map(({ key, label }) => ({
      key,
      label,
      isUnclassified: false,
      change: changeOf(0, before.get(key) ?? 0, 'neither'),
    }));
  return {
    total: changeOf(now[direction].value ?? 0, earlier[direction].value ?? 0, 'neither'),
    parts: Object.fromEntries(parts),
    gone: goneChanges(gone, 'neither'),
  };
}

const capitalChanges = ({
  now,
  earlier,
  window,
}: Stretches<Uncompared<CapitalMovementsCard>>): CapitalChanges => ({
  period: window.period,
  out: directionChanges('out', now, earlier),
  in: directionChanges('in', now, earlier),
  net: totalChange(
    window,
    [now.net.value ?? 0, earlier.net.value ?? 0],
    { filters: { categoryGroupTypes: ['capital'] } },
    { goodDirection: 'neither', percentBase: 'size' },
  ),
});

/** The compared Cards' loaders, each over a reading, given where the data starts. */
export function comparedCards(
  ctx: ServiceContext,
  { accountData, firstTransaction }: DataStart,
  writeDate?: DateWriter,
) {
  const windowOf = (reading: AnalyticsReading): ComparisonWindow => ({
    reading,
    period: comparisonPeriod(reading.period, reading),
    dataStart: accountData,
    flowsStart: firstTransaction,
    writeDate,
  });
  return {
    incomeByCategory: (reading: AnalyticsReading): Promise<IncomeByCategoryCard> =>
      loadCompared(
        ctx,
        windowOf(reading),
        incomeByCategory,
        ringChanges({
          type: 'income',
          goodDirection: 'up',
          shown: (minor) => minor,
          leftOut: (card) => 0 - card.unclassifiedOut,
        }),
      ),
    spendingByCategory: (reading: AnalyticsReading): Promise<SpendingByCategoryCard> =>
      loadCompared(
        ctx,
        windowOf(reading),
        spendingByCategory,
        ringChanges({
          type: 'expense',
          goodDirection: 'down',
          shown: (minor) => 0 - minor,
          leftOut: (card) => card.unclassifiedIn,
        }),
      ),
    capitalMovements: (reading: AnalyticsReading): Promise<CapitalMovementsCard> =>
      loadCompared(ctx, windowOf(reading), capitalMovements, capitalChanges),
  };
}
