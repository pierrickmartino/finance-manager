import type { NetWorthBridge } from './wealth';

/** A step's bar along the bridge, as shares of its width. */
export interface StepMark {
  start: number;
  width: number;
}

/** The bridge's marks, from the lowest amount it reaches (0) to the highest (1). */
export interface BridgeMarks {
  opening: number;
  steps: readonly StepMark[];
  closing: number;
}

/** Where everything stands when nothing moved: there is no range to place it on. */
const MIDDLE = 0.5;

/**
 * Where the bridge draws opening Net worth, each step from where the one before it ended, and
 * closing Net worth. It covers only the amounts reached, not zero: a step is small beside Net worth.
 */
export function bridgeMarks({ opening, steps, closing }: NetWorthBridge): BridgeMarks {
  const levels = steps.reduce<readonly number[]>(
    (reached, { amount }) => [...reached, reached.at(-1)! + amount],
    [opening.amount],
  );
  const low = Math.min(...levels);
  const range = Math.max(...levels) - low;
  const at = (amount: number): number => (range === 0 ? MIDDLE : (amount - low) / range);
  return {
    opening: at(opening.amount),
    steps: steps.map(({ amount }, index) => ({
      start: at(Math.min(levels[index]!, levels[index + 1]!)),
      width: range === 0 ? 0 : Math.abs(amount) / range,
    })),
    closing: at(closing.amount),
  };
}
