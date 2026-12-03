import type { TimeAxis } from '@/server/services/reporting/query';
import type { ChartSource } from './chart-data';
import { isDayKey } from './interval-label';

/** The words for the period each row stands for, so a yearly Card doesn't speak of months. */
export interface PeriodWords {
  noun: TimeAxis;
  adjective: string;
}

const PERIOD_WORDS = {
  day: { noun: 'day', adjective: 'Daily' },
  month: { noun: 'month', adjective: 'Monthly' },
  quarter: { noun: 'quarter', adjective: 'Quarterly' },
  year: { noun: 'year', adjective: 'Yearly' },
} as const satisfies Record<TimeAxis, PeriodWords>;

/**
 * The period of the rows, read from their keys (`2025`, `2025-Q1`, `2025-03`, `2025-03-14`);
 * months by default.
 */
export function periodWords(data: Pick<ChartSource, 'rows'>): PeriodWords {
  const keys = data.rows.map((row) => row.key).filter((key): key is string => key !== null);
  if (keys.length === 0) return PERIOD_WORDS.month;
  if (keys.every((key) => /^\d{4}$/.test(key))) return PERIOD_WORDS.year;
  if (keys.every((key) => /^\d{4}-Q[1-4]$/.test(key))) return PERIOD_WORDS.quarter;
  if (keys.every(isDayKey)) return PERIOD_WORDS.day;
  return PERIOD_WORDS.month;
}
