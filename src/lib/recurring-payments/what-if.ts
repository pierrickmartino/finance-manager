/** What the what-if total and the list's order need to know of a Recurring payment. */
export interface WhatIfPayment {
  key: string;
  /** Its Payee's name. */
  name: string;
  /** In CHF minor units; null when there is no FX rate yet. */
  yearlyMinor: number | null;
  /** Its next expected date, ISO. */
  nextDate: string;
}

/** The yearly cost without the payments left out. */
export interface WhatIf {
  totalMinor: number;
  /** How many payments are left out. */
  leftOut: number;
  /** What those cost a year. */
  leftOutMinor: number;
}

const sumYearly = (payments: readonly WhatIfPayment[]): number =>
  payments.reduce((sum, payment) => sum + (payment.yearlyMinor ?? 0), 0);

/** The total of `payments` without those named in `leftOutKeys`; an unlisted key is ignored. */
export function whatIfOf(
  payments: readonly WhatIfPayment[],
  leftOutKeys: readonly string[],
): WhatIf {
  const isLeftOut = (payment: WhatIfPayment) => leftOutKeys.includes(payment.key);
  const leftOut = payments.filter(isLeftOut);
  return {
    totalMinor: sumYearly(payments.filter((payment) => !isLeftOut(payment))),
    leftOut: leftOut.length,
    leftOutMinor: sumYearly(leftOut),
  };
}

/** `keys` with `key` added, or removed when it was there. */
export function togglePayment(keys: readonly string[], key: string): readonly string[] {
  return keys.includes(key) ? keys.filter((other) => other !== key) : [...keys, key];
}

export const PAYMENT_ORDERS = ['cost', 'next', 'payee'] as const;
export type PaymentOrder = (typeof PAYMENT_ORDERS)[number];

const COMPARE: Record<PaymentOrder, (a: WhatIfPayment, b: WhatIfPayment) => number> = {
  cost: (a, b) => (b.yearlyMinor ?? -1) - (a.yearlyMinor ?? -1),
  next: (a, b) => a.nextDate.localeCompare(b.nextDate),
  payee: (a, b) => a.name.localeCompare(b.name),
};

/** `payments` in the chosen order, as a new list. */
export function inOrder<T extends WhatIfPayment>(payments: readonly T[], order: PaymentOrder): T[] {
  return [...payments].sort(COMPARE[order]);
}
