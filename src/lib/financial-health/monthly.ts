/**
 * What Financial health's per-month charts draw (`MonthlyChart`): one figure in each calendar
 * month of the Period, worked out in the service.
 */
export interface MonthlyAmount {
  /** `2025-03`. */
  key: string;
  /** `Mar 2025`. */
  label: string;
  /** Cut short by the Period, or still running: set apart, and in no monthly figure. */
  isPartial: boolean;
  /** This month, still running. */
  isToDate: boolean;
  /** CHF minor units; 0 when nothing was booked. */
  amount: number;
  /** The Transactions behind it. */
  href: string;
}
