import type {
  Calculation,
  DataConfidence,
  IndicatorReference,
} from '@/lib/financial-health/indicator';
import type { ProfitAndLossRow } from '../analytics/profit-and-loss';
import { FLOWS_LEFT_OUT } from './sentences';
import { chf, emptyWord, unitChange, rowInput } from './figures';
import { unavailable } from './confidence';
import {
  categoryChanges,
  loadExpenseCategories,
  type ExpenseCategories,
  yearlyCategoryIncreases,
} from './expense-categories';
import { flowGrowthIndicator } from './flow-growth';
import { count, monthlyIndicator, MONTHLY_LIMITS } from './monthly-profit';
import type { MonthlyFigures } from './monthly';
import { stretchConfidences, type StretchConfidences } from './stretch-confidences';
import type { DimensionResult, HealthReading, Indicator } from './reading';
import { SPENDING_STRUCTURE } from './thresholds';

/**
 * Financial health's Spending structure: how Expense moves against the Comparison period, what a
 * complete month takes on average, how much of it the largest Categories make up, and the
 * Categories that rose and fell most. Expense is the Profit and loss's: net of refunds, Split lines
 * under their own Category, Unclassified left out.
 */

/** What the indicators over the Period read. */
interface ExpenseReading {
  /** The Profit and loss's Expense. */
  expense: ProfitAndLossRow;
  categories: ExpenseCategories;
  reference: IndicatorReference;
}

function averageMonthlyExpense(monthly: MonthlyFigures, data: DataConfidence): Indicator {
  const { complete, totals, tooFew, totalHref } = monthly;
  return {
    ...monthlyIndicator(monthly, data, 'expense'),
    id: 'averageMonthlyExpense',
    label: 'Average monthly Expense',
    description: 'What a complete month takes on average.',
    value: tooFew === null ? chf(totals.expense / complete.length) : null,
    calculation: {
      formula: 'Expense over the complete months ÷ number of complete months',
      inputs: [
        {
          id: 'overCompleteMonths',
          label: 'Expense over the complete months',
          value: chf(totals.expense),
          href: totalHref('expense'),
        },
        { id: 'completeMonths', label: 'Complete months', value: count(complete.length) },
      ],
      limits: MONTHLY_LIMITS,
    },
  };
}

/** Expense's largest Categories, at most five; one refunded more than it spent is none of them. */
function largestOf(
  { all }: ExpenseCategories,
  stretch: 'now' | 'earlier',
): { categories: ExpenseCategories['all']; total: number } {
  const categories = all
    .filter((category) => category[stretch] > 0)
    .toSorted((a, b) => b[stretch] - a[stretch])
    .slice(0, SPENDING_STRUCTURE.largestCategories);
  return { categories, total: categories.reduce((sum, one) => sum + one[stretch], 0) };
}

const largestCalculation = (
  largest: ExpenseCategories['all'],
  expense: ProfitAndLossRow,
): Calculation => ({
  formula: 'Expense of the five largest Categories ÷ Expense',
  inputs: [
    ...largest.map(({ key, label, now, nowHref }) => ({
      id: `category:${key}` as const,
      label,
      value: chf(now),
      href: nowHref,
    })),
    rowInput(expense),
  ],
  limits: [
    FLOWS_LEFT_OUT,
    'It is of Expense, not of Spent: Spending by Category on Analytics counts Unclassified money out too.',
    'A Category refunded more than it spent is not among them but lowers Expense, so the share can go above 100%.',
  ],
});

/** How concentrated Expense is: what its five largest Categories make up of it. */
function largestCategories(
  reading: ExpenseReading,
  { value: data, change: changeData }: StretchConfidences,
): Indicator {
  const { expense, categories, reference } = reading;
  const { value, earlier, change, href } = expense;
  const largest = largestOf(categories, 'now');
  const share = value > 0 ? largest.total / value : null;
  const isCompared = categories.note === null && earlier !== null && change !== null;
  const earlierShare =
    isCompared && earlier > 0 ? largestOf(categories, 'earlier').total / earlier : null;
  const hasChange = share !== null && earlierShare !== null;
  const noEarlierShare = `Not compared: Expense was ${emptyWord(earlier ?? 0)} over the Comparison period`;
  return {
    id: 'largestExpenseCategories',
    label: 'Five largest Categories, of Expense',
    description: 'How much of Expense its five largest Categories make up.',
    value: share === null ? null : { unit: 'percent', amount: share },
    reference,
    earlier: hasChange ? { unit: 'percent', amount: earlierShare } : null,
    // More or less concentrated is neither good nor bad.
    change: hasChange
      ? {
          ...unitChange('percentagePoints', share, earlierShare, change!, changeData),
          isGood: null,
        }
      : null,
    comparisonNote:
      isCompared && share !== null && earlierShare === null ? noEarlierShare : categories.note,
    assessment: 'neutral',
    confidence:
      share === null ? unavailable(`Expense is ${emptyWord(value)} over this Period.`, data) : data,
    calculation: largestCalculation(largest.categories, expense),
    href,
    links: [],
  };
}

export async function spendingStructure(
  health: HealthReading,
): Promise<DimensionResult<'spendingStructure'>> {
  const { from, to } = health.reading;
  const [{ rows }, categories, monthly, yearly] = await Promise.all([
    health.profitAndLoss,
    loadExpenseCategories(health),
    health.monthly,
    yearlyCategoryIncreases(health),
  ]);
  const expense = rows.find(({ id }) => id === 'expense');
  if (!expense) throw new Error('The Profit and loss has no "expense" row');
  const reading: ExpenseReading = {
    expense,
    categories,
    reference: { kind: 'period', from, to },
  };
  const [growth, confidences, monthlyData] = await Promise.all([
    flowGrowthIndicator(health, 'expense', expense),
    stretchConfidences(health),
    health.flowConfidence(monthly.dates),
  ]);
  return {
    keyIndicatorId: 'expenseGrowth',
    indicators: [
      growth,
      averageMonthlyExpense(monthly, monthlyData),
      largestCategories(reading, confidences),
    ],
    categoryChanges: categoryChanges(categories, expense.change?.label ?? null, confidences.change),
    yearlyCategoryIncreases: yearly,
  };
}
