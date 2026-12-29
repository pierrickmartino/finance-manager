import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { DataConfidence } from '@/lib/financial-health/indicator';
import type { Comparison } from '../analytics/key-figure-change';
import type { ProfitAndLossRow } from '../analytics/profit-and-loss';
import { unavailable } from './confidence';
import { chf, emptyWord } from './liquidity';
import { chfChange } from './profitability';
import type { DimensionResult } from './reading';

/**
 * Income growth: the % the Profit and loss gives beside Income's change against the Comparison
 * period (`percentOf`), told as a figure of its own with the CHF change beside it. That change
 * stays when no % says anything.
 */

interface IncomeGrowthReading {
  income: ProfitAndLossRow;
  comparison: Comparison;
  /** Why Income is not compared; null when it is. */
  comparisonNote: string | null;
  /** Over both stretches of days. */
  confidence: DataConfidence;
}

/** Why there is no growth; null when there is one. */
function noGrowth({ income, comparisonNote }: IncomeGrowthReading): string | null {
  const { earlier, change } = income;
  if (earlier === null || change === null) {
    return `${comparisonNote ?? 'Not compared: there is no Comparison period'}.`;
  }
  if (earlier <= 0) return `Income was ${emptyWord(earlier)} over the Comparison period.`;
  // From above zero to below it, no share of the one is the other (`percentOf`).
  if (income.value < 0) return 'Income is negative over this Period.';
  if (change.percent === null) {
    return "Income is too far from the Comparison period's for a % to say.";
  }
  return null;
}

export function incomeGrowthIndicator(
  reading: IncomeGrowthReading,
): DimensionResult['indicators'][number] {
  const { income, comparison, comparisonNote, confidence } = reading;
  const { from, to, page } = comparison.reading;
  const { earlier, change } = income;
  const reason = noGrowth(reading);
  return {
    id: 'incomeGrowth',
    label: 'Income growth',
    description: 'How much Income rose or fell, as a share of Income over the Comparison period.',
    value: reason === null ? { unit: 'percent', amount: change!.percent! } : null,
    reference: { kind: 'period', from, to },
    earlier: earlier === null ? null : chf(earlier),
    // Its % is the value itself.
    change: change && { ...chfChange(change), percent: null },
    comparisonNote,
    assessment: 'neutral',
    confidence: reason === null ? confidence : unavailable(reason, confidence),
    calculation: {
      formula: '(Income − Income over the Comparison period) ÷ Income over the Comparison period',
      inputs: [
        { label: 'Income', value: chf(income.value), href: income.href },
        {
          label: 'Income over the Comparison period',
          value: earlier === null ? null : chf(earlier),
          href: analyticsDrillUrl(page, comparison.earlier.query, { row: 'income' }),
        },
      ],
      limits: [
        'Capital, Transfers and what is still Unclassified are left out.',
        'There is no growth when Income was zero or negative over the Comparison period, is negative now, or moved by over 1000%.',
      ],
    },
    href: change?.href ?? income.href,
    links: [],
  };
}
