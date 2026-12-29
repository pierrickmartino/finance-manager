import { periodDates } from '@/lib/analytics/period';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import type {
  Assessment,
  ConfidenceReason,
  DataConfidence,
  IndicatorChange,
  IndicatorReference,
  IndicatorValue,
} from './indicator';
import type { HealthText } from './insight';

/**
 * How a Financial indicator is written, in the user's display settings. The only place its values
 * are rounded: whole CHF (`inFullWords` keeps the cents for a tooltip), one decimal for percentages and months, two for a ratio.
 */

export const CONFIDENCE_WORDS: Record<DataConfidence['level'], string> = {
  complete: 'Complete',
  partial: 'Partial',
  unavailable: 'Unavailable',
};

export const ASSESSMENT_WORDS: Record<Assessment, string> = {
  positive: 'Positive',
  neutral: 'Neutral',
  toWatch: 'To watch',
};

/** A number with one decimal, in the user's number format. */
const oneDecimal = (value: number, fmt: Formatter): string =>
  fmt.percent(value / 100).replace('%', '');

export function valueWords(value: IndicatorValue, fmt: Formatter): string {
  switch (value.unit) {
    case 'chf':
      return fmt.amount(Math.round(value.amount), { currency: BASE_CURRENCY, isWhole: true });
    case 'percent':
      return fmt.percent(value.amount);
    case 'percentagePoints':
      return `${oneDecimal(value.amount * 100, fmt)} percentage points`;
    case 'months':
      return `${oneDecimal(value.amount, fmt)} months`;
    case 'count':
      return String(value.amount);
    case 'ratio':
      return fmt.amount(Math.round(value.amount * 100));
    case 'date':
      return fmt.date(value.date);
  }
}

/** A CHF figure with the cents `valueWords` rounds away, for its tooltip; none in another unit. */
export const inFullWords = (
  value: IndicatorValue,
  fmt: Formatter,
  { hasPlus = false }: { hasPlus?: boolean } = {},
): string | undefined =>
  value.unit === 'chf'
    ? fmt.amount(Math.round(value.amount), { currency: BASE_CURRENCY, hasPlus })
    : undefined;

/** A Data confidence reason, with the figure it ends on: "Unclassified money is above …: CHF 15". */
export function reasonWords({ text, value }: ConfidenceReason, fmt: Formatter): string {
  return value ? `${text}: ${valueWords(value, fmt)}.` : text;
}

/** A text with its figures written in place: an insight's message or its condition. */
export const textWords = (text: HealthText, fmt: Formatter): string =>
  text.map((part) => (typeof part === 'string' ? part : valueWords(part, fmt))).join('');

/** Its sign, as a change says it; a minus is already in what `valueWords` writes. */
const plusOf = (amount: number): string => (amount > 0 ? '+' : '');

/** A change, signed: "+5.0 percentage points", or in CHF with its % when that says something. */
export function changeWords(
  change: Pick<IndicatorChange, 'unit' | 'amount' | 'percent'>,
  fmt: Formatter,
): string {
  if (change.unit !== 'chf') return `${plusOf(change.amount)}${valueWords(change, fmt)}`;
  const amount = fmt.amount(Math.round(change.amount), {
    currency: BASE_CURRENCY,
    isWhole: true,
    hasPlus: true,
  });
  return change.percent === null
    ? amount
    : `${amount} · ${plusOf(change.percent)}${fmt.percent(change.percent)}`;
}

/** The days an indicator reads: how a closed row names them, and their dates in full. */
export function referenceWords(
  reference: IndicatorReference,
  fmt: Formatter,
): { name: string; dates: string } {
  switch (reference.kind) {
    case 'period':
      return { name: 'Over the Period', dates: periodDates(reference, fmt.date) };
    case 'date': {
      const date = fmt.date(reference.date);
      return { name: `On ${date}`, dates: date };
    }
    case 'stretch':
      return { name: reference.label, dates: periodDates(reference, fmt.date) };
  }
}

/** The days an indicator reads in one line, where nothing beside it says the Period's. */
export function referenceLine(reference: IndicatorReference, fmt: Formatter): string {
  const { name, dates } = referenceWords(reference, fmt);
  return reference.kind === 'date' ? name : `${name}, ${dates}`;
}
