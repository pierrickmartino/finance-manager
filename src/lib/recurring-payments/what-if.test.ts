import { describe, expect, it } from 'vitest';
import { inOrder, togglePayment, whatIfOf, type WhatIfPayment } from './what-if';

const rent: WhatIfPayment = {
  key: 'rent',
  name: 'Rent',
  yearlyMinor: 2_400_000,
  nextDate: '2027-01-05',
};
const gym: WhatIfPayment = { key: 'gym', name: 'Gym', yearlyMinor: 89_000, nextDate: '2027-08-01' };
const tools: WhatIfPayment = {
  key: 'tools',
  name: 'Devtools',
  yearlyMinor: null,
  nextDate: '2026-12-28',
};
const payments = [gym, tools, rent];

describe('whatIfOf', () => {
  it('sums every yearly cost when nothing is left out, a payment with no FX rate adding 0', () => {
    expect(whatIfOf(payments, [])).toEqual({ totalMinor: 2_489_000, leftOut: 0, leftOutMinor: 0 });
  });

  it('takes the payments left out off the total', () => {
    expect(whatIfOf(payments, ['gym'])).toEqual({
      totalMinor: 2_400_000,
      leftOut: 1,
      leftOutMinor: 89_000,
    });
  });

  it('ignores a key that is no longer listed, such as one just dismissed', () => {
    expect(whatIfOf([rent], ['gym'])).toEqual({
      totalMinor: 2_400_000,
      leftOut: 0,
      leftOutMinor: 0,
    });
  });
});

describe('togglePayment', () => {
  it('leaves a payment out, then puts it back, without changing the list it was given', () => {
    const none: readonly string[] = [];
    const one = togglePayment(none, 'gym');
    expect(one).toEqual(['gym']);
    expect(togglePayment(one, 'gym')).toEqual([]);
    expect(none).toEqual([]);
  });
});

describe('inOrder', () => {
  const keys = (order: Parameters<typeof inOrder>[1]) =>
    inOrder(payments, order).map((payment) => payment.key);

  it('orders by yearly cost, highest first, with no FX rate last', () => {
    expect(keys('cost')).toEqual(['rent', 'gym', 'tools']);
  });

  it('orders by next expected date, soonest first', () => {
    expect(keys('next')).toEqual(['tools', 'rent', 'gym']);
  });

  it('orders by Payee name', () => {
    expect(keys('payee')).toEqual(['tools', 'gym', 'rent']);
  });
});
