import type { ReportHeader } from '@/server/services/reporting/headers';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a row or column key is a day's (an ISO date), not a month's, quarter's or year's. */
export const isDayKey = (key: string | null): boolean => key !== null && DAY_KEY.test(key);

/**
 * Whether an Interval is partial, and why: a header says whether it is cut short at the
 * Period's start (ADR-0016), a mark read from one says whether it is still running.
 */
export type PartialInterval = { isPartial: boolean } & (
  { isRunning: boolean } | Pick<ReportHeader, 'isCutShort'>
);

/** Still running: partial, and not because the Period starts after its first day. */
export function isRunningInterval(interval: PartialInterval): boolean {
  if (!interval.isPartial) return false;
  return 'isRunning' in interval ? interval.isRunning : !interval.isCutShort;
}

/**
 * What sets a partial Interval apart after its name (GLOSSARY: Interval): " to date" for the
 * running one, " (partial)" for one cut short at the Period's start, nothing for a complete
 * one. The one rule for every chart label, plate and accessible name.
 */
export function partialSuffix(interval: PartialInterval): string {
  if (!interval.isPartial) return '';
  return isRunningInterval(interval) ? ' to date' : ' (partial)';
}

/** A row or column's label, a partial Interval set apart (`partialSuffix`). */
export function intervalLabel(interval: { label: string } & PartialInterval): string {
  return `${interval.label}${partialSuffix(interval)}`;
}
