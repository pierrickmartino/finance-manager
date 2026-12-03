import { intervalLabel } from '@/lib/reporting/interval-label';
import { searchValues, transactionsHref } from '@/lib/transactions/links';
import type { PayeeTotalMonth } from '@/server/services/payees';

/**
 * The Payee detail pane's bars (docs/design-system.md, "Charts"): one per month of the Payee
 * total's window, its net in neutral ink over a zero line, money out drawn up and a month with a
 * positive net below. Positions are % of the plot's height, from its top. Amounts in minor units.
 */

export interface PayeeMonthBar {
  key: string;
  /** The month's name, a partial one set apart: "Mar 2026", "Dec 2025 (partial)", "Dec 2026 to date". */
  name: string;
  valueMinor: number;
  /** Where the bar starts and how tall it is, in % of the plot. */
  top: number;
  height: number;
  /** Money out: drawn up from the zero line; a positive net hangs below it. */
  isAboveZero: boolean;
  /** Cut short by the window, or still running ("to date"): hatched, as a partial Interval. */
  isSetApart: boolean;
  /** The Transactions list filtered to the Payee and the month. */
  href: string;
}

export interface PayeeMonthBarsPlot {
  /** Where the zero line sits, in % of the plot from its top. */
  zeroTop: number;
  bars: PayeeMonthBar[];
}

/** The Transactions list filtered to a Payee and one month's days in the window. */
export function payeeMonthHref(payeeId: string, month: PayeeTotalMonth): string {
  return transactionsHref(searchValues({ from: month.from, to: month.to, payeeId }));
}

/** The bars of a Payee's months, oldest first, on one scale spanning every month and zero. */
export function payeeMonthBars(
  payeeId: string,
  months: readonly PayeeTotalMonth[],
): PayeeMonthBarsPlot {
  // Money out goes up: a bar's height is the month's net, sign flipped.
  const plotted = months.map((month) => -month.valueMinor);
  const high = Math.max(0, ...plotted);
  const low = Math.min(0, ...plotted);
  const range = Math.max(1, high - low);
  // With nothing either side, the zero line sits at the foot, as under money out.
  const zeroTop = high === low ? 100 : (high / range) * 100;

  const bars = months.map((month, i): PayeeMonthBar => {
    const value = plotted[i]!;
    const height = (Math.abs(value) / range) * 100;
    const isAboveZero = value >= 0;
    return {
      key: month.key,
      name: intervalLabel({ ...month, isRunning: month.isToDate }),
      valueMinor: month.valueMinor,
      top: isAboveZero ? zeroTop - height : zeroTop,
      height,
      isAboveZero,
      isSetApart: month.isPartial,
      href: payeeMonthHref(payeeId, month),
    };
  });
  return { zeroTop, bars };
}
