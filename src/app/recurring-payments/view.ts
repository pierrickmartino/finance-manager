import { BASE_CURRENCY } from '@/lib/currency';
import type { BadgeTone } from '@/components/surface';
import { NUMBER_FORMATS, type Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import type { UrlParams } from '@/lib/reporting/report-params';
import {
  chargeKey,
  parseChargeKey,
  type Cadence,
  type CadenceRule,
  type ChargeRef,
  type RecurringPayment,
  type RecurringPaymentFlag,
  type RecurringPaymentState,
} from '@/server/services/recurring-payments';

const MONTHS = [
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

/**
 * A next expected date as the page says it: "around 5 April", with the year when it is not
 * `today`'s ("around 2 January 2026"). The date is an estimate, so it is never written exactly.
 */
export function aroundDate(iso: string, today: string): string {
  const [year, month, day] = iso.split('-');
  const sameYear = year === today.slice(0, 4);
  return `around ${Number(day)} ${MONTHS[Number(month) - 1]}${sameYear ? '' : ` ${year}`}`;
}

/**
 * How a yearly cost was worked out: the last amount × charges per year ("CHF 21.90 × 12"), and,
 * for a series not in CHF, the FX rate applied ("EUR 9.99 × 12 at 0.93 CHF/EUR").
 */
export function yearlyCostWorking(
  payment: Pick<RecurringPayment, 'currency' | 'lastAmountMinor' | 'chargesPerYear' | 'yearlyCost'>,
  fmt: Formatter,
): string {
  const working = `${fmt.amount(payment.lastAmountMinor, { currency: payment.currency })} × ${payment.chargesPerYear}`;
  const rate = payment.yearlyCost?.rate;
  if (payment.currency === BASE_CURRENCY || !rate) return working;
  const { decimal } = NUMBER_FORMATS[fmt.settings.numberFormat];
  const rateText = rate.rateToChf.replace('.', decimal);
  return `${working} at ${rateText} ${BASE_CURRENCY}/${payment.currency}`;
}

/**
 * Where a Recurring payment's row leads: the Drill-down of its charges. Series are not stored,
 * so the link names one by its latest charge (`charge=<kind>:<id>`), the one most likely to still
 * be in the series when the link is followed.
 */
export function drillHref(payment: { charges: readonly ChargeRef[] }): string {
  const latest = payment.charges.at(-1)!;
  const params = new URLSearchParams({ charge: chargeKey(latest) });
  return `/recurring-payments/drill?${params}`;
}

/** The charge a Drill-down link names; null when it names none. */
export function chargeFromParams(params: UrlParams): ChargeRef | null {
  const raw = Array.isArray(params.charge) ? params.charge[0] : params.charge;
  return parseChargeKey(raw?.trim() ?? '');
}

const CADENCE_LABELS = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  'half-yearly': 'Half-yearly',
  yearly: 'Yearly',
} as const satisfies Record<Cadence, string>;

export function cadenceLabel(cadence: Cadence): string {
  return CADENCE_LABELS[cadence];
}

/** "a and b", or "a, b and c". */
function listText(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * The fewest charges each cadence needs, as the empty state says it, grouped by count in the
 * order of `rules`: "at least 3 charges for monthly and quarterly, 2 for half-yearly and yearly".
 */
export function minimumChargesText(rules: readonly CadenceRule[]): string {
  const groups = [...Map.groupBy(rules, (rule) => rule.minCharges)];
  const parts = groups.map(([count, group], index) => {
    const cadences = listText(group.map((rule) => cadenceLabel(rule.cadence).toLowerCase()));
    return `${count}${index === 0 ? ' charges' : ''} for ${cadences}`;
  });
  return `at least ${parts.join(', ')}`;
}

/** A short label beside a Recurring payment, in a meaning tone: attention or neutral status. */
export interface Badge {
  label: string;
  tone: Extract<BadgeTone, 'warning' | 'info'>;
}

const STATE_BADGES = {
  active: null,
  missed: { label: 'Missed', tone: 'warning' },
  not_yet_imported: { label: 'Not yet imported', tone: 'info' },
  ended: null,
} as const satisfies Record<RecurringPaymentState, Badge | null>;

function flagBadge(
  flag: RecurringPaymentFlag,
  payment: Pick<RecurringPayment, 'currency' | 'lastAmountMinor' | 'previousAmountMinor'>,
  fmt: Formatter,
): Badge {
  if (flag === 'new') return { label: 'New', tone: 'info' };
  const from = fmt.amount(payment.previousAmountMinor, { currency: payment.currency });
  const to = fmt.amount(payment.lastAmountMinor, { currency: payment.currency });
  return { label: `Up from ${from} to ${to}`, tone: 'warning' };
}

/** The badges of a Recurring payment: its state (Missed, "Not yet imported") first, then its flags. */
export function badgesOf(
  payment: Pick<
    RecurringPayment,
    'currency' | 'lastAmountMinor' | 'previousAmountMinor' | 'state' | 'flags'
  >,
  fmt: Formatter,
): Badge[] {
  const state = STATE_BADGES[payment.state];
  return [...(state ? [state] : []), ...payment.flags.map((flag) => flagBadge(flag, payment, fmt))];
}

/** What the page lists in each section: the series not dismissed, by state, and the dismissed. */
export interface PageSections<T> {
  recurringPayments: T[];
  ended: T[];
  /** Ended or not, out of the total, each with a Restore button. */
  dismissed: T[];
}

/** Splits the listed series between the page's sections: the one place dismissal is filtered. */
export function sectionsOf<T extends Pick<RecurringPayment, 'dismissalId'>>(list: {
  recurringPayments: readonly T[];
  ended: readonly T[];
}): PageSections<T> {
  const isKept = (payment: T) => payment.dismissalId === null;
  return {
    recurringPayments: list.recurringPayments.filter(isKept),
    ended: list.ended.filter(isKept),
    dismissed: [...list.recurringPayments, ...list.ended].filter((payment) => !isKept(payment)),
  };
}

/** How many of its latest charges an opened row lists; its Drill-down lists them all. */
const LATEST_CHARGES = 6;

/** A listed Recurring payment as plain data, its words written, for the client's what-if list. */
export interface PaymentRowData {
  /** A series has no stored id: its first charge names it. */
  key: string;
  name: string;
  logoUrl: string | null;
  /** Its Drill-down. */
  href: string;
  cadence: string;
  /** "Next around 5 April". */
  nextText: string;
  nextDate: string;
  /** In CHF minor units; null, as its text, when there is no FX rate yet. */
  yearlyMinor: number | null;
  yearlyText: string | null;
  working: string;
  badges: Badge[];
  charges: ChargeRef[];
  /** Newest first. */
  latestCharges: { key: string; dateText: string; amountText: string }[];
}

export function paymentRowData(
  payment: RecurringPayment,
  today: string,
  fmt: Formatter,
): PaymentRowData {
  const { charges, currency, yearlyCost } = payment;
  return {
    key: chargeKey(charges[0]!),
    name: payment.payee.name,
    logoUrl: logoUrl(payment.payee.website),
    href: drillHref(payment),
    cadence: cadenceLabel(payment.cadence),
    nextText: `Next ${aroundDate(payment.nextExpectedDate, today)}`,
    nextDate: payment.nextExpectedDate,
    yearlyMinor: yearlyCost?.amountMinor ?? null,
    yearlyText: yearlyCost && fmt.amount(yearlyCost.amountMinor, { currency: BASE_CURRENCY }),
    working: yearlyCostWorking(payment, fmt),
    badges: badgesOf(payment, fmt),
    charges: charges.map(({ kind, id }) => ({ kind, id })),
    latestCharges: charges
      .slice(-LATEST_CHARGES)
      .reverse()
      .map((charge) => ({
        key: chargeKey(charge),
        dateText: fmt.date(charge.bookingDate),
        amountText: fmt.amount(charge.amountMinor, { currency }),
      })),
  };
}
