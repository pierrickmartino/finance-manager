import type { Formatter } from '@/lib/format';
import { logoUrl } from '@/lib/website';
import { CADENCES, chargeKey, type RecurringPayment } from '@/server/services/recurring-payments';
import { addMonths } from '@/server/services/recurring-payments/dates';
import { aroundDate, badgesOf, cadenceLabel, drillHref, yearlyCostWorking } from '../view';
import type { ProtoPayment } from './model';

function expectedDates(payment: RecurringPayment, today: string): string[] {
  if (payment.state === 'ended') return [];
  const { months } = CADENCES.find((rule) => rule.cadence === payment.cadence)!;
  const horizon = addMonths(today, 12);
  return Array.from({ length: 16 }, (_, i) =>
    addMonths(payment.lastChargeDate, months * (i + 1)),
  ).filter((date) => date <= horizon);
}

/** PROTOTYPE: the listed series as plain data for the client variants. */
export function toPrototype(
  payments: readonly RecurringPayment[],
  today: string,
  fmt: Formatter,
): ProtoPayment[] {
  return payments.map((payment) => ({
    key: chargeKey(payment.charges[0]!),
    name: payment.payee.name,
    logoUrl: logoUrl(payment.payee.website),
    href: drillHref(payment),
    cadence: cadenceLabel(payment.cadence),
    perYear: payment.chargesPerYear,
    state: payment.state,
    badges: payment.state === 'ended' ? [] : badgesOf(payment, fmt),
    lastText: fmt.amount(payment.lastAmountMinor, { currency: payment.currency }),
    working: yearlyCostWorking(payment, fmt),
    yearlyMinor: payment.yearlyCost?.amountMinor ?? null,
    nextDate: payment.nextExpectedDate,
    whenText:
      payment.state === 'ended'
        ? `Last charged ${fmt.date(payment.lastChargeDate)}`
        : `Next ${aroundDate(payment.nextExpectedDate, today)}`,
    charges: payment.charges.map((charge) => ({
      key: chargeKey(charge),
      date: charge.bookingDate,
      dateText: fmt.date(charge.bookingDate),
      amountMinor: charge.amountMinor,
      text: fmt.amount(charge.amountMinor, { currency: payment.currency }),
    })),
    expected: expectedDates(payment, today),
    isDismissed: payment.dismissalId !== null,
  }));
}
