/**
 * The Tax year (GLOSSARY): a whole calendar year by booking date. It is not a Period, whose
 * presets always end today. Pure, so the server and the browser read it alike. Dates are
 * `YYYY-MM-DD`.
 */

import { singleParam } from '@/lib/list-location';

/** The first year a Tax file can be read for: no earlier date is in any Bank's file. */
export const FIRST_TAX_YEAR = 1900;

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

/**
 * The Tax years to choose from, latest first: every one from the first Transaction's to the
 * current one. The last complete year is always among them, as the page opens on it.
 */
export function taxYearsFrom(firstBookingDate: string | null, today: string): number[] {
  const last = yearOf(today);
  const opened = defaultTaxYear(today);
  const first = firstBookingDate ? Math.min(yearOf(firstBookingDate), opened) : opened;
  const count = last - Math.max(first, FIRST_TAX_YEAR) + 1;
  return Array.from({ length: count }, (_, index) => last - index);
}

/** The Tax year a URL names; null when it is missing, repeated, unreadable or not offered. */
export function offeredTaxYear(
  param: string | string[] | undefined,
  years: readonly number[],
): number | null {
  const text = singleParam(param);
  return years.find((year) => String(year) === text) ?? null;
}

/** The Tax year a page's URL names; one missing, repeated, unreadable or not offered is the default. */
export function taxYearOf(
  param: string | string[] | undefined,
  years: readonly number[],
  today: string,
): number {
  return offeredTaxYear(param, years) ?? defaultTaxYear(today);
}
