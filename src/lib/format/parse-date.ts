import type { DateFormat } from './index';

const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** The order a format writes a date's parts in. */
const PART_ORDER: Record<DateFormat, readonly ('dd' | 'mm' | 'yyyy')[]> = {
  'dd.mm.yyyy': ['dd', 'mm', 'yyyy'],
  'dd/mm/yyyy': ['dd', 'mm', 'yyyy'],
  'mm/dd/yyyy': ['mm', 'dd', 'yyyy'],
  'yyyy-mm-dd': ['yyyy', 'mm', 'dd'],
};

const pad = (part: number): string => String(part).padStart(2, '0');

/** The ISO date of a year, month and day, or null when no such day exists (31 February). */
function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal ? `${year}-${pad(month)}-${pad(day)}` : null;
}

/**
 * Reads a date typed in the user's date format (e.g. "14.11.2025") as an ISO date. Any of
 * `.`, `/` and `-` separates the parts, a day or month may have one digit, the year has four;
 * an ISO date reads too. Null when the text is no real date.
 */
export function parseDate(text: string, dateFormat: DateFormat): string | null {
  const trimmed = text.trim();
  const iso = ISO.exec(trimmed);
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const parts = trimmed.split(/[./-]/);
  if (parts.length !== 3) return null;
  const order = PART_ORDER[dateFormat];
  const read = Object.fromEntries(order.map((name, index) => [name, parts[index]!])) as Record<
    'dd' | 'mm' | 'yyyy',
    string
  >;
  if (!/^\d{4}$/.test(read.yyyy) || !/^\d{1,2}$/.test(read.mm) || !/^\d{1,2}$/.test(read.dd)) {
    return null;
  }
  return isoDate(Number(read.yyyy), Number(read.mm), Number(read.dd));
}
