/**
 * The geometry of a per-month chart (`MonthlyChart`): one bar per month from a zero line, up above
 * zero and down below it. Positions are in % of the plot's height, from its top.
 */

export interface MonthBar {
  top: number;
  height: number;
}

export interface MonthBars {
  /** Where the zero line sits. */
  zeroTop: number;
  /** The largest amount above zero: what the plot's top stands for; 0 without one. */
  top: number;
  bars: MonthBar[];
}

export function monthBars(amounts: readonly number[]): MonthBars {
  const top = Math.max(0, ...amounts);
  const span = top + Math.max(0, ...amounts.map((amount) => -amount));
  // With nothing booked, the zero line sits at the foot.
  const zeroTop = span === 0 ? 100 : (top / span) * 100;
  return {
    zeroTop,
    top,
    bars: amounts.map((amount) => {
      const height = span === 0 ? 0 : (Math.abs(amount) / span) * 100;
      return { top: amount > 0 ? zeroTop - height : zeroTop, height };
    }),
  };
}

/** The most month labels that fit side by side on a phone. */
const MAX_LABELS = 6;

/** Whether the month at `index` of `count` is labelled: evenly spaced, back from the latest. */
export const isMonthLabelled = (index: number, count: number): boolean =>
  (count - 1 - index) % Math.ceil(count / MAX_LABELS) === 0;
