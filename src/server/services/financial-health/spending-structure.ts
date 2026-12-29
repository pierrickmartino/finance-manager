import { analyticsDrillUrl } from '@/lib/analytics/links';
import { periodDates } from '@/lib/analytics/period';
import type { DataConfidence, IndicatorReference } from '@/lib/financial-health/indicator';
import type { Comparison } from '../analytics/key-figure-change';
import type { ProfitAndLossRow } from '../analytics/profit-and-loss';
import { unavailable } from './confidence';
import {
  categoryChanges,
  loadExpenseCategories,
  type ExpenseCategories,
} from './expense-categories';
import { chf, emptyWord } from './liquidity';
import { count, monthlyIndicator, MONTHLY_LIMITS } from './monthly-profit';
import type { MonthlyFigures } from './monthly';
import { chfChange, unitChange } from './profitability';
import type { DimensionResult, HealthReading } from './reading';
import { SPENDING_STRUCTURE } from './thresholds';

/**
 * Financial health's Spending structure: how Expense moves against the Comparison period, what a
 * complete month takes on average, how much of it the largest Categories make up, and the
 * Categories that rose and fell most. Expense is the Profit and loss's: net of refunds, Split lines
 * under their own Category, Unclassified left out.
 */

type Indicator = DimensionResult['indicators'][number];

const LEFT_OUT = 'Capital, Transfers and what is still Unclassified are left out.';

/** What the indicators over the Period read. */
interface ExpenseReading {
  /** The Profit and loss's Expense. */
  expense: ProfitAndLossRow;
  comparison: Comparison;
  categories: ExpenseCategories;
  reference: IndicatorReference;
}

/** Why there is no growth; null when there is one. */
function noGrowth({ expense, categories }: ExpenseReading): string | null {
  const { earlier, change } = expense;
  if (categories.note !== null) return `${categories.note}.`;
  if (earlier === null || change === null) return 'Not compared.';
  if (earlier <= 0) return `Expense was ${emptyWord(earlier)} over the Comparison period.`;
  // From above zero to below it, no share of the one is the other (`percentOf`).
  if (expense.value < 0) return 'Expense is negative over this Period.';
  if (change.percent === null)
    return "Expense is too far from the Comparison period's for a % to say.";
  return null;
}

/**
 * Expense's growth: the % the Profit and loss gives beside its change, with the CHF change beside
 * it, which stays when no % says anything.
 */
function expenseGrowth(reading: ExpenseReading, data: DataConfidence): Indicator {
  const { expense, comparison, categories, reference } = reading;
  const { value, earlier, change, href } = expense;
  // Without an FX rate, one of the two is unknown rather than zero.
  const isCompared = categories.note === null && earlier !== null && change !== null;
  const reason = noGrowth(reading);
  return {
    id: 'expenseGrowth',
    label: 'Expense growth',
    description: "How much Expense rose or fell, as a share of the Comparison period's.",
    value: reason === null ? { unit: 'percent', amount: change!.percent! } : null,
    reference,
    earlier: isCompared ? chf(earlier) : null,
    // Its % is the value itself.
    change: isCompared ? { ...chfChange(change), percent: null } : null,
    comparisonNote: categories.note,
    assessment: 'neutral',
    confidence: reason === null ? data : unavailable(reason, data),
    calculation: {
      formula:
        '(Expense − Expense over the Comparison period) ÷ Expense over the Comparison period',
      inputs: [
        { label: 'Expense', value: chf(value), href },
        {
          label: `Expense over the Comparison period, ${periodDates(comparison.period, comparison.writeDate)}`,
          value: isCompared ? chf(earlier) : null,
          href: analyticsDrillUrl(comparison.reading.page, comparison.earlier.query, {
            row: 'expense',
          }),
        },
      ],
      limits: [
        LEFT_OUT,
        'There is no growth when Expense was zero or negative over the Comparison period, is negative now, or moved by over 1000%.',
      ],
    },
    href: change?.href ?? href,
    links: [],
  };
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
          label: 'Expense over the complete months',
          value: chf(totals.expense),
          href: totalHref('expense'),
        },
        { label: 'Complete months', value: count(complete.length) },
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

/** How concentrated Expense is: what its five largest Categories make up of it. */
function largestCategories(reading: ExpenseReading, data: DataConfidence): Indicator {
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
      ? { ...unitChange('percentagePoints', share, earlierShare, change!), isGood: null }
      : null,
    comparisonNote:
      isCompared && share !== null && earlierShare === null ? noEarlierShare : categories.note,
    assessment: 'neutral',
    confidence:
      share === null ? unavailable(`Expense is ${emptyWord(value)} over this Period.`, data) : data,
    calculation: {
      formula: 'Expense of the five largest Categories ÷ Expense',
      inputs: [
        ...largest.categories.map(({ label, now, nowHref }) => ({
          label,
          value: chf(now),
          href: nowHref,
        })),
        { label: 'Expense', value: chf(value), href },
      ],
      limits: [
        LEFT_OUT,
        'It is of Expense, not of Spent: Spending by Category on Analytics counts Unclassified money out too.',
        'A Category refunded more than it spent is not among them but lowers Expense, so the share can go above 100%.',
      ],
    },
    href,
    links: [],
  };
}

export async function spendingStructure(health: HealthReading): Promise<DimensionResult> {
  const { from, to } = health.reading;
  const [{ rows }, comparison, categories, monthly] = await Promise.all([
    health.profitAndLoss,
    health.comparison,
    loadExpenseCategories(health),
    health.monthly,
  ]);
  const expense = rows.find(({ id }) => id === 'expense');
  if (!expense) throw new Error('The Profit and loss has no "expense" row');
  const reading: ExpenseReading = {
    expense,
    comparison,
    categories,
    reference: { kind: 'period', from, to },
  };
  // Growth reads the Comparison period too, when there is one to read.
  const growthDates = { from: expense.change === null ? from : comparison.period.from, to };
  const [growthData, periodData, monthlyData] = await Promise.all([
    health.flowConfidence(growthDates),
    health.flowConfidence({ from, to }),
    health.flowConfidence(monthly.dates),
  ]);
  return {
    keyIndicatorId: 'expenseGrowth',
    indicators: [
      expenseGrowth(reading, growthData),
      averageMonthlyExpense(monthly, monthlyData),
      largestCategories(reading, periodData),
    ],
    categoryChanges: categoryChanges(categories, expense.change?.label ?? null),
  };
}
