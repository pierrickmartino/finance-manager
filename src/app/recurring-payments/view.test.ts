import { describe, expect, it } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { CADENCES, type RecurringPayment } from '@/server/services/recurring-payments';
import {
  aroundDate,
  badgesOf,
  cadenceLabel,
  chargeFromParams,
  drillHref,
  minimumChargesText,
  paymentRowData,
  sectionsOf,
  yearlyCostWorking,
} from './view';

const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

describe('aroundDate', () => {
  it('names the day and month in the current year', () => {
    expect(aroundDate('2025-04-05', '2025-03-20')).toBe('around 5 April');
  });

  it('adds the year when it is not the current one', () => {
    expect(aroundDate('2026-01-02', '2025-12-20')).toBe('around 2 January 2026');
  });
});

describe('yearlyCostWorking', () => {
  it('shows a CHF series as its last amount times its charges per year', () => {
    expect(
      yearlyCostWorking(
        { currency: 'CHF', lastAmountMinor: 2190, chargesPerYear: 12, yearlyCost: null },
        fmt,
      ),
    ).toBe('CHF 21.90 × 12');
  });

  it('shows a quarterly series times 4', () => {
    expect(
      yearlyCostWorking(
        { currency: 'CHF', lastAmountMinor: 120000, chargesPerYear: 4, yearlyCost: null },
        fmt,
      ),
    ).toBe("CHF 1'200.00 × 4");
  });

  it('adds the FX rate used for a series in another Currency', () => {
    expect(
      yearlyCostWorking(
        {
          currency: 'EUR',
          lastAmountMinor: 999,
          chargesPerYear: 12,
          yearlyCost: {
            amountMinor: 11149,
            rate: {
              currency: 'EUR',
              date: '2025-10-04',
              rateDate: '2025-10-03',
              rateToChf: '0.93',
            },
          },
        },
        fmt,
      ),
    ).toBe('EUR 9.99 × 12 at 0.93 CHF/EUR');
  });

  it('writes the rate with the decimal separator of the number format', () => {
    const dot = createFormatter({ numberFormat: 'dot', dateFormat: 'dd.mm.yyyy' });
    expect(
      yearlyCostWorking(
        {
          currency: 'EUR',
          lastAmountMinor: 999,
          chargesPerYear: 12,
          yearlyCost: {
            amountMinor: 11149,
            rate: {
              currency: 'EUR',
              date: '2025-10-04',
              rateDate: '2025-10-03',
              rateToChf: '0.93',
            },
          },
        },
        dot,
      ),
    ).toBe('EUR 9,99 × 12 at 0,93 CHF/EUR');
  });
});

describe('the Drill-down link', () => {
  const LAST = '2b8e6f3a-5c74-4fa0-9c90-3b4f5e6d7c82';
  const charges = [
    { kind: 'transaction', id: '1c7a5d2f-4b63-4e9f-8b8f-2a3e4d5c6b71' },
    { kind: 'transaction', id: LAST },
  ] as const;

  it('names the series by its latest charge and reads that charge back', () => {
    const href = drillHref({ charges });

    expect(href).toBe(`/recurring-payments/drill?charge=transaction%3A${LAST}`);
    const params = Object.fromEntries(new URL(href, 'http://localhost').searchParams);
    expect(chargeFromParams(params)).toEqual({ kind: 'transaction', id: LAST });
  });

  it('reads nothing back from a missing or malformed charge, or one of an unknown kind', () => {
    for (const params of [
      {},
      { charge: LAST },
      { charge: 'transaction:' },
      { charge: ':x' },
      { charge: `payee:${LAST}` },
    ]) {
      expect(chargeFromParams(params)).toBeNull();
    }
  });
});

describe('cadenceLabel', () => {
  it('reads monthly in sentence case', () => {
    expect(cadenceLabel('monthly')).toBe('Monthly');
  });

  it('reads the longer cadences in sentence case', () => {
    expect(cadenceLabel('quarterly')).toBe('Quarterly');
    expect(cadenceLabel('half-yearly')).toBe('Half-yearly');
    expect(cadenceLabel('yearly')).toBe('Yearly');
  });
});

describe('minimumChargesText', () => {
  it('names the fewest charges each cadence needs, grouped by count', () => {
    expect(minimumChargesText(CADENCES)).toBe(
      'at least 3 charges for monthly and quarterly, 2 for half-yearly and yearly',
    );
  });
});

describe('badgesOf', () => {
  const payment: Parameters<typeof badgesOf>[0] = {
    currency: 'CHF',
    lastAmountMinor: 1100,
    previousAmountMinor: 1000,
    state: 'active',
    flags: [],
  };

  it('has no badge for an active series with no flag', () => {
    expect(badgesOf(payment, fmt)).toEqual([]);
  });

  it('shows a price increase with both amounts, and New', () => {
    expect(badgesOf({ ...payment, flags: ['price_increase', 'new'] }, fmt)).toEqual([
      { label: 'Up from CHF 10.00 to CHF 11.00', tone: 'warning' },
      { label: 'New', tone: 'info' },
    ]);
  });

  it('shows Missed as a warning and "Not yet imported" as neutral status, before the flags', () => {
    expect(badgesOf({ ...payment, state: 'missed', flags: ['new'] }, fmt)).toEqual([
      { label: 'Missed', tone: 'warning' },
      { label: 'New', tone: 'info' },
    ]);
    expect(badgesOf({ ...payment, state: 'not_yet_imported' }, fmt)).toEqual([
      { label: 'Not yet imported', tone: 'info' },
    ]);
  });
});

describe('sectionsOf', () => {
  const series = (name: string, dismissalId: string | null) => ({ name, dismissalId });

  it('keeps the listed and Ended series that are not dismissed, and gathers the dismissed ones', () => {
    const list = {
      recurringPayments: [series('Netflix', null), series('Gym', 'd1')],
      ended: [series('Spotify', null), series('Magazine', 'd2')],
    };

    expect(sectionsOf(list)).toEqual({
      recurringPayments: [series('Netflix', null)],
      ended: [series('Spotify', null)],
      dismissed: [series('Gym', 'd1'), series('Magazine', 'd2')],
    });
  });
});

describe('paymentRowData', () => {
  const charges = Array.from({ length: 8 }, (_, index) => ({
    kind: 'transaction' as const,
    id: `00000000-0000-4000-8000-00000000000${index}`,
    transactionId: `00000000-0000-4000-8000-00000000000${index}`,
    accountId: 'account',
    bookingDate: `2025-0${index + 1}-05`,
    amountMinor: 2190,
  }));
  const payment: RecurringPayment = {
    payee: { id: 'payee', name: 'Streamflix', website: null },
    currency: 'CHF',
    cadence: 'monthly',
    chargesPerYear: 12,
    lastAmountMinor: 2190,
    previousAmountMinor: 2190,
    lastChargeDate: '2025-08-05',
    nextExpectedDate: '2025-09-05',
    yearlyCost: null,
    state: 'active',
    flags: [],
    dismissalId: null,
    charges,
  };

  it('lists the latest six charges, newest first, and keeps every charge for Dismiss', () => {
    const row = paymentRowData(payment, '2025-08-20', fmt);
    expect(row.latestCharges).toHaveLength(6);
    expect(row.latestCharges[0]).toMatchObject({
      dateText: '05.08.2025',
      amountText: 'CHF 21.90',
    });
    expect(row.charges).toHaveLength(8);
    expect(row.nextText).toBe('Next around 5 September');
  });

  it('has no yearly cost, as a figure or as text, without an FX rate', () => {
    const row = paymentRowData(payment, '2025-08-20', fmt);
    expect(row.yearlyMinor).toBeNull();
    expect(row.yearlyText).toBeNull();
  });
});
