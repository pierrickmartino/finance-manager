import { analyticsDrillUrl } from '@/lib/analytics/links';
import { NO_FX_RATE_NOTE } from '../analytics/card-comparison';
import type { ProfitAndLossRow } from '../analytics/profit-and-loss';
import { runReportQuery, type ReportTable } from '../reporting';
import type { ReportQueryInput } from '../reporting/query';
import { unavailable } from './confidence';
import { chf, emptyWord } from './liquidity';
import { chfChange } from './profitability';
import type { DimensionResult, HealthReading } from './reading';

/**
 * Income growth and Expense growth, by one rule: the % the Profit and loss gives beside the flow's
 * change against the Comparison period (`percentOf`), told as a figure of its own with the CHF
 * change beside it. That change stays when no % says anything.
 */

const LABELS = { income: 'Income', expense: 'Expense' } as const;

type GrowingFlow = keyof typeof LABELS;

/** Its Transactions all lack an FX rate: its total is unknown, not zero. */
export const isUnknownTotal = ({ total, unconvertedCount }: ReportTable): boolean =>
  total === null && unconvertedCount > 0;

/** Whether a flow that reads zero over some dates is unknown over them. */
async function isUnknownOver(
  { ctx }: HealthReading,
  type: GrowingFlow,
  dateRange: ReportQueryInput['dateRange'],
): Promise<boolean> {
  return isUnknownTotal(
    await runReportQuery(ctx, { filters: { categoryGroupTypes: [type] }, dateRange }),
  );
}

/** Why there is no %, for a flow that is compared; null when there is one. */
function noPercent(label: string, value: number, earlier: number, percent: number | null) {
  if (earlier <= 0) return `${label} was ${emptyWord(earlier)} over the Comparison period.`;
  // From above zero to below it, no share of the one is the other (`percentOf`).
  if (value < 0) return `${label} is negative over this Period.`;
  if (percent === null) return `${label} is too far from the Comparison period's for a % to say.`;
  return null;
}

/** Why the flow is not compared; null when it is. */
async function noComparison(
  health: HealthReading,
  type: GrowingFlow,
  { value, earlier, change }: ProfitAndLossRow,
): Promise<string | null> {
  if (earlier === null || change === null) {
    const { comparisonNote } = await health.profitAndLoss;
    return comparisonNote ?? 'Not compared: there is no Comparison period';
  }
  const { period } = await health.comparison;
  const isUnknown =
    (value === 0 && (await isUnknownOver(health, type, health.reading.range))) ||
    (earlier === 0 && (await isUnknownOver(health, type, { kind: 'fixed', ...period })));
  return isUnknown ? NO_FX_RATE_NOTE : null;
}

/** `flow` is the Profit and loss's row of that `type`. */
export async function flowGrowthIndicator(
  health: HealthReading,
  type: GrowingFlow,
  flow: ProfitAndLossRow,
): Promise<DimensionResult['indicators'][number]> {
  const label = LABELS[type];
  const { from, to, page } = health.reading;
  const { value, href } = flow;
  const [comparison, note] = await Promise.all([
    health.comparison,
    noComparison(health, type, flow),
  ]);
  const earlier = note === null ? flow.earlier : null;
  const change = note === null ? flow.change : null;
  const reason =
    earlier === null || change === null
      ? `${note}.`
      : noPercent(label, value, earlier, change.percent);
  // It reads the Comparison period too, when the Transactions cover it.
  const confidence = await health.flowConfidence({
    from: flow.change === null ? from : comparison.period.from,
    to,
  });
  return {
    id: `${type}Growth`,
    label: `${label} growth`,
    description: `How much ${label} rose or fell, as a share of ${label} over the Comparison period.`,
    value: reason === null ? { unit: 'percent', amount: change!.percent! } : null,
    reference: { kind: 'period', from, to },
    earlier: earlier === null ? null : chf(earlier),
    // Its % is the value itself.
    change: change && { ...chfChange(change), percent: null },
    comparisonNote: note,
    assessment: 'neutral',
    confidence: reason === null ? confidence : unavailable(reason, confidence),
    calculation: {
      formula: `(${label} − ${label} over the Comparison period) ÷ ${label} over the Comparison period`,
      inputs: [
        { label, value: chf(value), href },
        {
          label: `${label} over the Comparison period`,
          value: earlier === null ? null : chf(earlier),
          href: analyticsDrillUrl(page, comparison.earlier.query, { row: type }),
        },
      ],
      limits: [
        'Capital, Transfers and what is still Unclassified are left out.',
        `There is no growth when ${label} was zero or negative over the Comparison period, is negative now, or moved by over 1000%.`,
      ],
    },
    href: change?.href ?? href,
    links: [],
  };
}
