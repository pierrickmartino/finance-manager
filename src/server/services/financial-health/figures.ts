import type { IndicatorChange } from '@/lib/financial-health/indicator';
import type { KeyFigureChange } from '../analytics/key-figure-change';

/** How every dimension's module puts an amount and its change to the indicators' contract. */

export const chf = (amount: number) => ({ unit: 'chf', amount }) as const;

/** An amount no share or number of months can be read on, in a word. */
export const emptyWord = (amount: number): string => (amount === 0 ? 'zero' : 'negative');

/** A CHF amount's change, as the Profit and loss gives it. */
export const chfChange = ({ amount, percent, direction, isGood, label, href }: KeyFigureChange) =>
  ({ unit: 'chf', amount, percent, direction, isGood, label, href }) satisfies IndicatorChange;

/** A rate's or a ratio's change, over the Transactions `flow`'s own compares; up is good for both. */
export function unitChange(
  unit: 'percentagePoints' | 'ratio',
  now: number,
  before: number,
  flow: KeyFigureChange,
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
  };
}
