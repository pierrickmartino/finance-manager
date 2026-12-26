/**
 * The one shared formatter for amounts and dates. Every screen renders numbers and dates
 * through it, so the user's display settings apply everywhere. Pure: safe on server and client.
 *
 * Server components: `const fmt = await getFormatter()` from `@/server/formatter`.
 * Client components: `const fmt = useFormatter()` from `@/components/formatter-provider`.
 */

import { parseDecimalRate } from './decimal-rate';

export const NUMBER_FORMATS = {
  apostrophe: { group: "'", decimal: '.', example: "1'234.50" },
  comma: { group: ',', decimal: '.', example: '1,234.50' },
  dot: { group: '.', decimal: ',', example: '1.234,50' },
  space: { group: ' ', decimal: ',', example: '1 234,50' },
} as const;

export type NumberFormat = keyof typeof NUMBER_FORMATS;

export const DATE_FORMATS = ['dd.mm.yyyy', 'dd/mm/yyyy', 'yyyy-mm-dd', 'mm/dd/yyyy'] as const;

export type DateFormat = (typeof DATE_FORMATS)[number];

export interface DisplaySettings {
  numberFormat: NumberFormat;
  dateFormat: DateFormat;
}

/** Swiss by default: 1'234.50 and dd.mm.yyyy. */
export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  numberFormat: 'apostrophe',
  dateFormat: 'dd.mm.yyyy',
};

export interface AmountOptions {
  /** ISO code. Sets the number of decimals and, when given, prefixes the result ("CHF 1'234.50"). */
  currency?: string;
  /** False leaves the Currency's code out but keeps its decimals, e.g. for an editable amount. */
  hasCurrencyCode?: boolean;
  /** Rounds to whole units (half away from zero) and drops the decimals, e.g. for chart axes. */
  isWhole?: boolean;
  /** Writes the plus of an amount above zero, where a minus would stand ("CHF +250.00"). */
  hasPlus?: boolean;
}

export interface DateTimeOptions {
  /** Adds the seconds ("10:05:09"). */
  hasSeconds?: boolean;
}

export interface Formatter {
  readonly settings: DisplaySettings;
  /** Formats an amount held as integer minor units (ADR-0002). */
  amount(minor: number, options?: AmountOptions): string;
  /** Formats an ISO date (`YYYY-MM-DD`), or a timestamp in Swiss local time. */
  date(value: string | Date): string;
  /** Formats a timestamp as its Swiss local date and time ("01.07.2025 10:05"). */
  dateTime(value: Date, options?: DateTimeOptions): string;
  /** Formats a share between 0 and 1 as a percentage with one decimal ("1.2%"). */
  percent(share: number): string;
  /** Formats an FX rate held as decimal text with four decimals ("0.9412"). */
  rate(decimalText: string): string;
  /** Formats an FX rate entered by hand with every digit it has, at least four ("0.0061234"). */
  exactRate(decimalText: string): string;
  /** Formats a reporting period key: `2025-03` → "Mar 2025", `2025-Q1` → "Q1 2025", `2025`. */
  period(key: string): string;
}

const DEFAULT_FRACTION_DIGITS = 2;
const fractionDigitsCache = new Map<string, number>();

/** Minor-unit decimals of a Currency (2 when none is given). */
export function fractionDigits(currency: string | undefined): number {
  if (!currency) return DEFAULT_FRACTION_DIGITS;
  let digits = fractionDigitsCache.get(currency);
  if (digits === undefined) {
    digits =
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? DEFAULT_FRACTION_DIGITS;
    fractionDigitsCache.set(currency, digits);
  }
  return digits;
}

function groupThousands(digits: string, separator: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

function withCode(number: string, { currency, hasCurrencyCode = true }: AmountOptions): string {
  return currency && hasCurrencyCode ? `${currency} ${number}` : number;
}

function signOf(minor: number, { hasPlus = false }: AmountOptions): string {
  if (minor < 0) return '-';
  return minor > 0 && hasPlus ? '+' : '';
}

export function formatAmount(
  minor: number,
  numberFormat: NumberFormat,
  options: AmountOptions = {},
): string {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Amount must be an integer number of minor units, got ${minor}`);
  }
  const { group, decimal } = NUMBER_FORMATS[numberFormat];
  const digits = fractionDigits(options.currency);
  const scale = 10 ** digits;
  const abs = Math.abs(minor);
  if (options.isWhole) {
    const units = Math.round(abs / scale);
    const number = `${units > 0 ? signOf(minor, options) : ''}${groupThousands(String(units), group)}`;
    return withCode(number, options);
  }
  const whole = groupThousands(String(Math.floor(abs / scale)), group);
  const fraction = digits > 0 ? decimal + String(abs % scale).padStart(digits, '0') : '';
  const number = `${signOf(minor, options)}${whole}${fraction}`;
  return withCode(number, options);
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY_TIME_ZONE = 'Europe/Zurich';

function isoDateInZurich(value: Date): string {
  // en-CA renders dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

export function formatDate(value: string | Date, dateFormat: DateFormat): string {
  const iso = value instanceof Date ? isoDateInZurich(value) : value;
  const match = ISO_DATE.exec(iso);
  if (!match) {
    throw new Error(`Expected an ISO date (YYYY-MM-DD), got "${iso}"`);
  }
  const [, yyyy, mm, dd] = match as unknown as [string, string, string, string];
  return dateFormat.replace('yyyy', yyyy).replace('mm', mm).replace('dd', dd);
}

const TIME_FORMATS = {
  minutes: new Intl.DateTimeFormat('en-GB', {
    timeZone: DISPLAY_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }),
  seconds: new Intl.DateTimeFormat('en-GB', {
    timeZone: DISPLAY_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }),
};

export function formatDateTime(
  value: Date,
  dateFormat: DateFormat,
  { hasSeconds = false }: DateTimeOptions = {},
): string {
  const time = TIME_FORMATS[hasSeconds ? 'seconds' : 'minutes'].format(value);
  return `${formatDate(value, dateFormat)} ${time}`;
}

const PERCENT_TENTHS = 1000;

export function formatPercent(share: number, numberFormat: NumberFormat): string {
  const tenths = Math.round(share * PERCENT_TENTHS);
  const sign = tenths < 0 ? '-' : '';
  const abs = Math.abs(tenths);
  const { group, decimal } = NUMBER_FORMATS[numberFormat];
  const whole = groupThousands(String(Math.floor(abs / 10)), group);
  return `${sign}${whole}${decimal}${abs % 10}%`;
}

const RATE_DIGITS = 4;

/**
 * An FX rate (decimal text, as stored) with four decimals, rounded half away from zero on the
 * text itself, so no binary fraction creeps in: "0.93065" → "0.9307".
 */
export function formatRate(decimalText: string, numberFormat: NumberFormat): string {
  const rate = parseDecimalRate(decimalText);
  const fraction = rate.fraction.padEnd(RATE_DIGITS + 1, '0');
  const kept = BigInt(rate.whole + fraction.slice(0, RATE_DIGITS));
  const units = Number(fraction[RATE_DIGITS]) >= 5 ? kept + 1n : kept;
  const scale = 10n ** BigInt(RATE_DIGITS);
  const { group, decimal } = NUMBER_FORMATS[numberFormat];
  const whole = groupThousands(String(units / scale), group);
  return `${whole}${decimal}${String(units % scale).padStart(RATE_DIGITS, '0')}`;
}

/** An FX rate (decimal text) with every digit it has, and at least four decimals. */
export function formatExactRate(decimalText: string, numberFormat: NumberFormat): string {
  const { whole, fraction } = parseDecimalRate(decimalText);
  const { group, decimal } = NUMBER_FORMATS[numberFormat];
  return `${groupThousands(whole, group)}${decimal}${fraction.padEnd(RATE_DIGITS, '0')}`;
}

/**
 * A share with its explicit sign, as `percent` writes it: "+1.2%", "-1.0%", "0.0%". Zero has no
 * sign; `minus` is the character a fall starts with ("-" by default).
 */
export function formatSignedPercent(
  share: number,
  percent: (share: number) => string,
  minus = '-',
): string {
  const sign = share > 0 ? '+' : share < 0 ? minus : '';
  return `${sign}${percent(Math.abs(share))}`;
}

/** Months' short names, January first, as periods and dates are said. */
export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
/** Months' names in full, January first, as a period is named on a chart's plate. */
const MONTH_NAMES_IN_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const PERIOD_KEY = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?|-Q([1-4]))?$/;

/** Whether `key` is a reporting period key (`YYYY-MM-DD`, `YYYY-MM`, `YYYY-Qn` or `YYYY`). */
export const isPeriodKey = (key: string): boolean => PERIOD_KEY.test(key);

/**
 * A reporting period key (day `YYYY-MM-DD`, month `YYYY-MM`, quarter `YYYY-Qn` or year `YYYY`)
 * for display: "14 Mar 2025", "Mar 2025", "Q1 2025", "2025"; its month in full ("14 March
 * 2025", "March 2025") with `isInFull`.
 */
export function formatPeriod(
  key: string,
  { isInFull = false }: { isInFull?: boolean } = {},
): string {
  const match = PERIOD_KEY.exec(key);
  if (!match) {
    throw new Error(`Expected a period key (YYYY-MM-DD, YYYY-MM, YYYY-Qn or YYYY), got "${key}"`);
  }
  const [, year, month, day, quarter] = match;
  const monthName = (isInFull ? MONTH_NAMES_IN_FULL : MONTH_NAMES)[Number(month) - 1];
  if (day) return `${Number(day)} ${monthName} ${year}`;
  if (month) return `${monthName} ${year}`;
  if (quarter) return `Q${quarter} ${year}`;
  return year!;
}

export function createFormatter(settings: DisplaySettings): Formatter {
  return {
    settings,
    amount: (minor, options) => formatAmount(minor, settings.numberFormat, options),
    date: (value) => formatDate(value, settings.dateFormat),
    dateTime: (value, options) => formatDateTime(value, settings.dateFormat, options),
    percent: (share) => formatPercent(share, settings.numberFormat),
    rate: (decimalText) => formatRate(decimalText, settings.numberFormat),
    exactRate: (decimalText) => formatExactRate(decimalText, settings.numberFormat),
    period: (key) => formatPeriod(key),
  };
}
