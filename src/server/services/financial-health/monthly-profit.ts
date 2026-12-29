import type { DataConfidence, IndicatorValue } from '@/lib/financial-health/indicator';
import type { FlowFigureId } from '../analytics/flow-figures';
import { COMPLETE_MONTHS_NOT_COMPARED, FLOWS_LEFT_OUT, ONLY_COMPLETE_MONTHS } from './sentences';
import { unavailable } from './confidence';
import type { MonthlyFigures } from './monthly';
import type { Indicator } from './reading';

/**
 * How regular Profit is, for Financial health's Profitability: what a complete calendar month of
 * the Period leaves on average, and how many of them leave something.
 */

export const MONTHLY_LIMITS = [ONLY_COMPLETE_MONTHS, FLOWS_LEFT_OUT] as const;

export const count = (amount: number): IndicatorValue => ({ unit: 'count', amount });

/** What every monthly indicator shares; `data` is the Data confidence over the complete months. */
export const monthlyIndicator = (
  { reference, tooFew, totalHref }: MonthlyFigures,
  data: DataConfidence,
  figure: FlowFigureId = 'profit',
) => ({
  reference,
  earlier: null,
  change: null,
  comparisonNote: COMPLETE_MONTHS_NOT_COMPARED,
  assessment: 'neutral' as const,
  confidence: tooFew === null ? data : unavailable(tooFew, data),
  href: totalHref(figure),
  links: [],
});

function averageMonthlyProfit(monthly: MonthlyFigures, data: DataConfidence): Indicator {
  const { complete, totals, tooFew, totalHref } = monthly;
  return {
    ...monthlyIndicator(monthly, data),
    id: 'averageMonthlyProfit',
    label: 'Average monthly Profit',
    description: 'What a complete month leaves on average.',
    value: tooFew === null ? { unit: 'chf', amount: totals.profit / complete.length } : null,
    calculation: {
      formula: 'Profit over the complete months ÷ number of complete months',
      inputs: [
        {
          id: 'overCompleteMonths',
          label: 'Profit over the complete months',
          value: { unit: 'chf', amount: totals.profit },
          href: totalHref('profit'),
        },
        { id: 'completeMonths', label: 'Complete months', value: count(complete.length) },
      ],
      limits: MONTHLY_LIMITS,
    },
  };
}

function profitableMonths(monthly: MonthlyFigures, data: DataConfidence): Indicator {
  const { complete, tooFew } = monthly;
  const profitable = complete.filter(({ profit }) => profit > 0).length;
  return {
    ...monthlyIndicator(monthly, data),
    id: 'profitableMonths',
    label: 'Profitable months',
    description: 'How many of the complete months end with a Profit above zero.',
    value: tooFew === null ? { unit: 'percent', amount: profitable / complete.length } : null,
    calculation: {
      formula: 'Complete months with a Profit above zero ÷ complete months',
      inputs: [
        {
          id: 'profitableMonths',
          label: 'Months with a Profit above zero',
          value: count(profitable),
        },
        { id: 'completeMonths', label: 'Complete months', value: count(complete.length) },
      ],
      limits: [...MONTHLY_LIMITS, 'A month at exactly zero is not a profitable one.'],
    },
  };
}

export const monthlyProfitIndicators = (
  monthly: MonthlyFigures,
  data: DataConfidence,
): Indicator[] => [averageMonthlyProfit(monthly, data), profitableMonths(monthly, data)];
