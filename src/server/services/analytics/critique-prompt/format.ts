import type { AmountChange, Compared } from '@/lib/analytics/cards';
import { periodDates, presetLabel } from '@/lib/analytics/period';
import {
  formatAmount,
  formatPercent,
  formatRate,
  formatSignedPercent,
  type NumberFormat,
} from '@/lib/format';
import { BASE_CURRENCY } from '../../fx/constants';
import type { KeyFigureChange } from '../key-figure-change';
import type { AnalyticsReading } from '../reading';

/**
 * How the Critique prompt (GLOSSARY, ADR-0040) says its figures and Periods: the same words for
 * every section, so an assistant reads them one way throughout.
 */

/**
 * One fixed number format whatever the reader's display settings: the prompt is read by an
 * assistant, not on screen, and the Swiss grouping matches its preamble.
 */
export const PROMPT_NUMBER_FORMAT: NumberFormat = 'apostrophe';

/** An amount in CHF, whole francs, rounded half away from zero: "CHF 1'234", "CHF -58" (ADR-0033). */
export function chf(minor: number): string {
  return formatAmount(minor, PROMPT_NUMBER_FORMAT, { currency: BASE_CURRENCY, isWhole: true });
}

const signOf = (value: number): string => (value > 0 ? '+' : value < 0 ? '-' : '');

/** An FX rate, as exact decimal text, to four decimals: "0.9412", "1'234.9400". */
export function rate(decimalText: string): string {
  return formatRate(decimalText, PROMPT_NUMBER_FORMAT);
}

/** A change in CHF with its explicit sign (ADR-0044): "CHF +500", "CHF -58", "CHF 0". */
export function signedChf(minor: number): string {
  const number = formatAmount(Math.abs(minor), PROMPT_NUMBER_FORMAT, { isWhole: true });
  return `${BASE_CURRENCY} ${signOf(minor)}${number}`;
}

/** A change as a share with its explicit sign and one decimal: "+25.0%". */
export function signedPercent(share: number): string {
  return formatSignedPercent(share, (magnitude) => formatPercent(magnitude, PROMPT_NUMBER_FORMAT));
}

/** A part's share of a whole (0–1), one decimal and no sign: "75.0%". */
export function share(part: number): string {
  return formatPercent(part, PROMPT_NUMBER_FORMAT);
}

/** A change's amount, then its % when there is one: "CHF +500 (+25.0%)". */
export function changeInWords(change: Pick<KeyFigureChange, 'amount' | 'percent'>): string {
  const amount = signedChf(change.amount);
  return change.percent === null ? amount : `${amount} (${signedPercent(change.percent)})`;
}

/**
 * The Period a reading is over, in words and dates: its preset's name, when it was chosen by one,
 * then its first day to today ("Last 12 months, 21 May 2024 – 20 May 2025 (today)").
 */
export function readingInWords({ period, from, to }: AnalyticsReading): string {
  const dates = `${periodDates({ from, to })} (today)`;
  return period.kind === 'preset' ? `${presetLabel(period.preset, to)}, ${dates}` : dates;
}

/**
 * The line saying what a breakdown's changes are against, or why there are none. The dates are in
 * words, as everywhere in the prompt.
 */
export function comparisonLine({
  changes,
  note,
}: Compared<{ period: { from: string; to: string } }>): string {
  return changes
    ? `Comparison period: ${periodDates(changes.period)}. Each "change" is against the same figure over it, in CHF, then as a % of it.`
    : `${note ?? 'Not compared'}.`;
}

/** A change after its amount: ", change CHF +701 (+70.1%)"; nothing when not compared. */
export const withChange = (change: AmountChange | undefined): string =>
  change ? `, change ${changeInWords(change)}` : '';
