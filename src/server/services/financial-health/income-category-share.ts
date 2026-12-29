import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { CalculationInput, DataConfidence } from '@/lib/financial-health/indicator';
import type { ProfitAndLossRow } from '../analytics/profit-and-loss';
import type { AnalyticsReading } from '../analytics/reading';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { FLOWS_LEFT_OUT } from './sentences';
import { chf, emptyWord } from './figures';
import { unavailable } from './confidence';
import type { Indicator } from './reading';

/**
 * How much of Income depends on one Category: the largest positive Income Category total over the
 * Profit and loss's Income. Analytics' Income by Category shares Received instead, which counts
 * the money in still Unclassified; this one never does.
 */

interface LargestCategory {
  name: string;
  /** CHF minor units, always above zero. */
  amount: number;
  href: string;
}

/** The Income Category bringing in the most over the Period; null when none is above zero. */
export async function loadLargestIncomeCategory(
  ctx: ServiceContext,
  { range, page }: AnalyticsReading,
): Promise<LargestCategory | null> {
  const report = await runReportQuery(ctx, {
    filters: { categoryGroupTypes: ['income'] },
    dateRange: range,
    rows: 'category',
    columns: null,
  });
  return report.rows.reduce<LargestCategory | null>((largest, { key, label }, index) => {
    const amount = report.rowTotals[index] ?? 0;
    if (amount <= (largest?.amount ?? 0)) return largest;
    return { name: label, amount, href: analyticsDrillUrl(page, report.query, { row: key }) };
  }, null);
}

interface IncomeCategoryShareReading {
  income: ProfitAndLossRow;
  largest: LargestCategory | null;
  reading: AnalyticsReading;
  confidence: DataConfidence;
}

const largestInput = (largest: LargestCategory | null): CalculationInput =>
  largest === null
    ? { id: 'largestCategory', label: 'Largest Income Category', value: null }
    : {
        id: 'largestCategory',
        label: `Largest Income Category: ${largest.name}`,
        value: chf(largest.amount),
        href: largest.href,
      };

export function largestIncomeCategoryShareIndicator({
  income,
  largest,
  reading: { from, to },
  confidence,
}: IncomeCategoryShareReading): Indicator {
  // With Income above zero, some Category is too.
  const share = largest !== null && income.value > 0 ? largest.amount / income.value : null;
  return {
    id: 'largestIncomeCategoryShare',
    label: "Largest Income Category's share of Income",
    description: 'How much of Income comes from the Category that brings in the most.',
    value: share === null ? null : { unit: 'percent', amount: share },
    reference: { kind: 'period', from, to },
    earlier: null,
    change: null,
    comparisonNote: 'Not compared: the largest Category can differ from one Period to another',
    assessment: 'neutral',
    confidence:
      share === null
        ? unavailable(`Income is ${emptyWord(income.value)} over this Period.`, confidence)
        : confidence,
    calculation: {
      formula: 'Largest Income Category total ÷ Income',
      inputs: [
        largestInput(largest),
        { id: 'income', label: 'Income', value: chf(income.value), href: income.href },
      ],
      limits: [
        FLOWS_LEFT_OUT,
        'It can pass 100% when another Income Category nets below zero.',
        'There is no share when Income is zero or negative.',
      ],
    },
    href: largest?.href ?? income.href,
    links: [],
  };
}
