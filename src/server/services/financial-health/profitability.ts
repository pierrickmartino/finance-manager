import type {
  DataConfidence,
  IndicatorChange,
  IndicatorReference,
} from '@/lib/financial-health/indicator';
import type { ProfitAndLossRow, ProfitAndLossRowId } from '../analytics/profit-and-loss';
import type { KeyFigureChange } from '../analytics/key-figure-change';
import { unavailable } from './confidence';
import { emptyWord } from './liquidity';
import { monthlyProfitIndicators } from './monthly-profit';
import type { DimensionResult, HealthReading } from './reading';

/**
 * Financial health's Profitability: Profit, the Profit rate (GLOSSARY) and Income divided by
 * Expense over the Period, read off Analytics' Profit and loss, so the two pages agree; then how
 * regular Profit is, month by month.
 */

type Indicator = DimensionResult['indicators'][number];

/** The rows Profitability reads, over the Period. */
interface ProfitRows {
  income: ProfitAndLossRow;
  expense: ProfitAndLossRow;
  profit: ProfitAndLossRow;
}

const LEFT_OUT = 'Capital, Transfers and what is still Unclassified are left out.';

/** Profit as a share of Income; none when Income is zero or negative (GLOSSARY: Profit rate). */
const rateOf = (profit: number, income: number): number | null =>
  income > 0 ? profit / income : null;

/** A CHF amount's change, as the Profit and loss gives it. */
export const chfChange = ({ amount, percent, direction, isGood, label, href }: KeyFigureChange) =>
  ({ unit: 'chf', amount, percent, direction, isGood, label, href }) satisfies IndicatorChange;

/** A rate's or a ratio's change, over the Transactions Profit's own compares; up is good for both. */
export function unitChange(
  unit: 'percentagePoints' | 'ratio',
  now: number,
  before: number,
  profit: KeyFigureChange,
): IndicatorChange {
  const amount = now - before;
  const direction = amount > 0 ? 'up' : amount < 0 ? 'down' : 'flat';
  return {
    unit,
    amount,
    percent: null,
    direction,
    isGood: direction === 'flat' ? null : direction === 'up',
    label: profit.label,
    href: profit.href,
  };
}

function profitIndicator(
  { income, expense, profit }: ProfitRows,
  reference: IndicatorReference,
  comparisonNote: string | null,
  confidence: DataConfidence,
): Indicator {
  return {
    id: 'profit',
    label: 'Profit',
    description: 'What is left of Income once Expense is taken off.',
    value: { unit: 'chf', amount: profit.value },
    reference,
    earlier: profit.earlier === null ? null : { unit: 'chf', amount: profit.earlier },
    change: profit.change && chfChange(profit.change),
    comparisonNote,
    assessment: 'neutral',
    confidence,
    calculation: {
      formula: 'Income − Expense',
      inputs: [
        { label: 'Income', value: { unit: 'chf', amount: income.value }, href: income.href },
        { label: 'Expense', value: { unit: 'chf', amount: expense.value }, href: expense.href },
      ],
      limits: [LEFT_OUT],
    },
    href: profit.href,
    links: [],
  };
}

function profitRateIndicator(
  { income, profit }: ProfitRows,
  reference: IndicatorReference,
  comparisonNote: string | null,
  confidence: DataConfidence,
  changeConfidence: DataConfidence,
): Indicator {
  const rate = rateOf(profit.value, income.value);
  // Both are null together, when the Transactions cover too little of the Comparison period.
  const isCompared = profit.earlier !== null && income.earlier !== null;
  const earlier = isCompared ? rateOf(profit.earlier!, income.earlier!) : null;
  const hasChange = rate !== null && earlier !== null && profit.change !== null;
  const noEarlierRate = `Not compared: Income was ${emptyWord(income.earlier ?? 0)} over the Comparison period`;
  return {
    id: 'profitRate',
    label: 'Profit rate',
    description: 'How much of Income stays as Profit.',
    value: rate === null ? null : { unit: 'percent', amount: rate },
    reference,
    earlier: hasChange ? { unit: 'percent', amount: earlier } : null,
    change: hasChange
      ? {
          ...unitChange('percentagePoints', rate, earlier, profit.change!),
          confidence: changeConfidence,
        }
      : null,
    comparisonNote:
      isCompared && rate !== null && earlier === null ? noEarlierRate : comparisonNote,
    assessment: 'neutral',
    confidence:
      rate === null
        ? unavailable(`Income is ${emptyWord(income.value)} over this Period.`, confidence)
        : confidence,
    calculation: {
      formula: 'Profit ÷ Income',
      inputs: [
        { label: 'Profit', value: { unit: 'chf', amount: profit.value }, href: profit.href },
        { label: 'Income', value: { unit: 'chf', amount: income.value }, href: income.href },
      ],
      limits: [LEFT_OUT, 'There is no rate when Income is zero or negative.'],
    },
    href: profit.href,
    links: [],
  };
}

/** Income divided by Expense; none when Expense is zero or negative. */
const ratioOf = (income: number, expense: number): number | null =>
  expense > 0 ? income / expense : null;

function incomeToExpenseIndicator(
  { income, expense, profit }: ProfitRows,
  reference: IndicatorReference,
  comparisonNote: string | null,
  confidence: DataConfidence,
): Indicator {
  const ratio = ratioOf(income.value, expense.value);
  const isCompared = income.earlier !== null && expense.earlier !== null;
  const earlier = isCompared ? ratioOf(income.earlier!, expense.earlier!) : null;
  const hasChange = ratio !== null && earlier !== null && profit.change !== null;
  const noEarlierRatio = `Not compared: Expense was ${emptyWord(expense.earlier ?? 0)} over the Comparison period`;
  return {
    id: 'incomeToExpenseRatio',
    label: 'Income-to-expense ratio',
    description: 'How many times Income covers Expense.',
    value: ratio === null ? null : { unit: 'ratio', amount: ratio },
    reference,
    earlier: hasChange ? { unit: 'ratio', amount: earlier } : null,
    change: hasChange ? unitChange('ratio', ratio, earlier, profit.change!) : null,
    comparisonNote:
      isCompared && ratio !== null && earlier === null ? noEarlierRatio : comparisonNote,
    assessment: 'neutral',
    confidence:
      ratio === null
        ? unavailable(`Expense is ${emptyWord(expense.value)} over this Period.`, confidence)
        : confidence,
    calculation: {
      formula: 'Income ÷ Expense',
      inputs: [
        { label: 'Income', value: { unit: 'chf', amount: income.value }, href: income.href },
        { label: 'Expense', value: { unit: 'chf', amount: expense.value }, href: expense.href },
      ],
      limits: [LEFT_OUT, 'There is no ratio when Expense is zero or negative.'],
    },
    // Profit's Transactions are those of Income and of Expense.
    href: profit.href,
    links: [],
  };
}

export async function profitability(health: HealthReading): Promise<DimensionResult> {
  const { from, to } = health.reading;
  const [{ rows, comparisonNote }, confidence, monthly, { period }] = await Promise.all([
    health.profitAndLoss,
    health.flowConfidence({ from, to }),
    health.monthly,
    health.comparison,
  ]);
  const [monthlyConfidence, changeConfidence] = await Promise.all([
    health.flowConfidence(monthly.dates),
    health.flowConfidence({ from: period.from, to }),
  ]);
  const row = (id: ProfitAndLossRowId): ProfitAndLossRow => {
    const found = rows.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`The Profit and loss has no "${id}" row`);
    return found;
  };
  const read: ProfitRows = {
    income: row('income'),
    expense: row('expense'),
    profit: row('profit'),
  };
  const reference: IndicatorReference = { kind: 'period', from, to };
  return {
    keyIndicatorId: 'profitRate',
    indicators: [
      profitIndicator(read, reference, comparisonNote, confidence),
      profitRateIndicator(read, reference, comparisonNote, confidence, changeConfidence),
      incomeToExpenseIndicator(read, reference, comparisonNote, confidence),
      ...monthlyProfitIndicators(monthly, monthlyConfidence),
    ],
    monthlyProfit: monthly.amounts('profit'),
  };
}
