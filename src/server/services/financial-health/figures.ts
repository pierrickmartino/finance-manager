import type {
  CalculationInput,
  DataConfidence,
  IndicatorChange,
} from '@/lib/financial-health/indicator';
import type { KeyFigureChange } from '../analytics/key-figure-change';
import type { ProfitAndLossRow } from '../analytics/profit-and-loss';

/** How every dimension's module puts an amount and its change to the indicators' contract. */

export const chf = (amount: number) => ({ unit: 'chf', amount }) as const;

/** An amount no share or number of months can be read on, in a word. */
export const emptyWord = (amount: number): string => (amount === 0 ? 'zero' : 'negative');

/** A row of the Profit and loss as a figure another one is worked out from. */
export const rowInput = ({ id, label, value, href }: ProfitAndLossRow): CalculationInput => ({
  id,
  label,
  value: chf(value),
  href,
});

/** A CHF amount's change, as the Profit and loss gives it, with the confidence of what it compares. */
export const chfChange = (
  { amount, percent, direction, isGood, label, href }: KeyFigureChange,
  confidence: DataConfidence,
) =>
  ({
    unit: 'chf',
    amount,
    percent,
    direction,
    isGood,
    label,
    href,
    confidence,
  }) satisfies IndicatorChange;

/** A rate's or a ratio's change, over the Transactions `flow`'s own compares; up is good for both. */
export function unitChange(
  unit: 'percentagePoints' | 'ratio',
  now: number,
  before: number,
  flow: KeyFigureChange,
  confidence: DataConfidence,
): IndicatorChange {
  const amount = now - before;
  const direction = amount > 0 ? 'up' : amount < 0 ? 'down' : 'flat';
  return {
    unit,
    amount,
    percent: null,
    direction,
    isGood: direction === 'flat' ? null : direction === 'up',
    label: flow.label,
    href: flow.href,
    confidence,
  };
}
