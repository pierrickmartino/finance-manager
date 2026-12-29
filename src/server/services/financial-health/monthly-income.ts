import type { DataConfidence } from '@/lib/financial-health/indicator';
import type { MonthlyAmount, MonthMark } from '@/lib/financial-health/monthly';
import { unavailable } from './confidence';
import { chf } from './liquidity';
import type { MonthlyFigures } from './monthly';
import type { DimensionResult } from './reading';

/**
 * The range of Income from month to month: its lowest and its highest complete calendar month,
 * each an indicator and a mark on Income per month. When several months share the amount, the
 * latest stands for them.
 */

const WORDS: Record<
  MonthMark,
  { id: string; label: string; description: string; formula: string }
> = {
  lowest: {
    id: 'lowestMonthlyIncome',
    label: 'Lowest monthly Income',
    description: 'The least Income a complete month brought in.',
    formula: 'The smallest Income of the complete months',
  },
  highest: {
    id: 'highestMonthlyIncome',
    label: 'Highest monthly Income',
    description: 'The most Income a complete month brought in.',
    formula: 'The largest Income of the complete months',
  },
};

export interface MonthlyIncome {
  /** Every month of the Period, the lowest and the highest complete ones marked. */
  months: MonthlyAmount[];
  indicators: DimensionResult['indicators'];
}

/** The latest complete month at the extreme; undefined when there are too few to say. */
function extremeOf(
  months: readonly MonthlyAmount[],
  tooFew: string | null,
  mark: MonthMark,
): MonthlyAmount | undefined {
  if (tooFew !== null) return undefined;
  const complete = months.filter(({ isPartial }) => !isPartial);
  const amounts = complete.map(({ amount }) => amount);
  const extreme = mark === 'lowest' ? Math.min(...amounts) : Math.max(...amounts);
  return complete.findLast(({ amount }) => amount === extreme);
}

function extremeIndicator(
  mark: MonthMark,
  month: MonthlyAmount | undefined,
  { complete, reference, tooFew, totalHref }: MonthlyFigures,
  data: DataConfidence,
): DimensionResult['indicators'][number] {
  const { formula, ...words } = WORDS[mark];
  return {
    ...words,
    value: month ? chf(month.amount) : null,
    reference,
    earlier: null,
    change: null,
    comparisonNote: 'Not compared: it reads complete months only',
    assessment: 'neutral',
    confidence: tooFew === null ? data : unavailable(tooFew, data),
    calculation: {
      formula,
      inputs: [
        ...(month
          ? [{ label: `Income in ${month.label}`, value: chf(month.amount), href: month.href }]
          : []),
        { label: 'Complete months', value: { unit: 'count', amount: complete.length } },
      ],
      limits: [
        'Only complete calendar months count, one with nothing booked included.',
        'When several months share the amount, the latest is given.',
        'Capital, Transfers and what is still Unclassified are left out.',
      ],
    },
    href: month?.href ?? totalHref('income'),
    links: [],
  };
}

/** `data` is the Data confidence over the complete months. */
export function monthlyIncome(monthly: MonthlyFigures, data: DataConfidence): MonthlyIncome {
  const months = monthly.amounts('income');
  const lowest = extremeOf(months, monthly.tooFew, 'lowest');
  const highest = extremeOf(months, monthly.tooFew, 'highest');
  const marksOf = (month: MonthlyAmount): MonthMark[] => [
    ...(month === lowest ? (['lowest'] as const) : []),
    ...(month === highest ? (['highest'] as const) : []),
  ];
  return {
    months: months.map((month) => {
      const marks = marksOf(month);
      return marks.length === 0 ? month : { ...month, marks };
    }),
    indicators: [
      extremeIndicator('lowest', lowest, monthly, data),
      extremeIndicator('highest', highest, monthly, data),
    ],
  };
}
