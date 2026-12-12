import { searchValues, transactionsHref } from '@/lib/transactions/links';
import type { PayeeTotalInterval } from '@/server/services/payees';
import { moneyOutScale, monthName } from './month-scale';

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
  isPartial: boolean;
  /** The Transactions list filtered to the Payee and the month. */
  href: string;
}

export interface PayeeMonthBarsPlot {
  /** Where the zero line sits, in % of the plot from its top. */
  zeroTop: number;
  bars: PayeeMonthBar[];
}

/** The Transactions list filtered to a Payee, and to some days if given (inclusive). */
export function payeeTransactionsHref(
  payeeId: string,
  days?: { from: string; to: string },
): string {
  const dates = days ? { from: days.from, to: days.to } : {};
  return transactionsHref(searchValues({ ...dates, payeeId }));
}

/** The Transactions list filtered to a Payee and one month's days in the window. */
export function payeeMonthHref(payeeId: string, month: PayeeTotalInterval): string {
  return payeeTransactionsHref(payeeId, month);
}

/** The bars of a Payee's months, oldest first, on one scale spanning every month and zero. */
export function payeeMonthBars(
  payeeId: string,
  months: readonly PayeeTotalInterval[],
): PayeeMonthBarsPlot {
  // Money out goes up: a bar's height is the month's net, sign flipped.
  const plotted = months.map((month) => -month.valueMinor);
  const { out, span } = moneyOutScale(months.map((month) => month.valueMinor));
  const range = Math.max(1, span);
  // With nothing either side, the zero line sits at the foot, as under money out.
  const zeroTop = span === 0 ? 100 : (out / range) * 100;

  const bars = months.map((month, i): PayeeMonthBar => {
    const value = plotted[i]!;
    const height = (Math.abs(value) / range) * 100;
    const isAboveZero = value >= 0;
    return {
      key: month.key,
      name: monthName(month),
      valueMinor: month.valueMinor,
      top: isAboveZero ? zeroTop - height : zeroTop,
      height,
      isAboveZero,
      isPartial: month.isPartial,
      href: payeeMonthHref(payeeId, month),
    };
  });
  return { zeroTop, bars };
}
