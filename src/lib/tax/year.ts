/**
 * The Tax year (GLOSSARY): a whole calendar year by booking date. It is not a Period, whose
 * presets always end today. Pure, so the server and the browser read it alike. Dates are
 * `YYYY-MM-DD`.
 */

/** The days a Tax year is read over, both included. */
export interface TaxYearDates {
  from: string;
  /** 31 December, or today while the year is still running. */
  to: string;
  /** True for the current year, whose figures stop today. */
  isToDate: boolean;
}

/** The calendar year a date falls in. */
export const yearOf = (date: string): number => Number(date.slice(0, 4));

/** The Tax year the Tax file opens on: the last complete one, being filed. */
export const defaultTaxYear = (today: string): number => yearOf(today) - 1;

/** The days of a Tax year no later than today's; the current one stops today. */
export function taxYearDates(year: number, today: string): TaxYearDates {
  const isToDate = year === yearOf(today);
  return { from: `${year}-01-01`, to: isToDate ? today : `${year}-12-31`, isToDate };
}
