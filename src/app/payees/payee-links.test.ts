import { describe, expect, test } from 'vitest';
import { payeeTransactionsHref } from './payee-links';

describe('payeeTransactionsHref', () => {
  test('opens the Transactions list filtered to the Payee and an Interval', () => {
    expect(payeeTransactionsHref('p1', { from: '2026-03-01', to: '2026-03-31' })).toBe(
      '/transactions?from=2026-03-01&to=2026-03-31&payeeId=p1',
    );
  });

  test('opens every Transaction of the Payee without days', () => {
    expect(payeeTransactionsHref('p1')).toBe('/transactions?payeeId=p1');
  });

  test('keeps an Interval clipped to the Period to its days in the Period', () => {
    const toDate = { from: '2026-12-01', to: '2026-12-03' };
    expect(payeeTransactionsHref('p1', toDate)).toBe(
      '/transactions?from=2026-12-01&to=2026-12-03&payeeId=p1',
    );
  });
});
