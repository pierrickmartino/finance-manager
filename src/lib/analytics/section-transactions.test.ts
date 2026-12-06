import { describe, expect, it } from 'vitest';
import { ALL_TRANSACTIONS, periodTransactions } from './section-transactions';

describe('periodTransactions', () => {
  it("links to the list over the page's Period, named as this Period", () => {
    // Act
    const link = periodTransactions({ from: '2025-12-01', to: '2026-12-06' });

    // Assert
    expect(link).toEqual({
      href: '/transactions?from=2025-12-01&to=2026-12-06',
      label: 'Transactions in this Period',
    });
  });

  it("names a pinned Card's own Period in the label", () => {
    // Act
    const link = periodTransactions({ from: '2026-01-01', to: '2026-12-06' }, 'Year to date');

    // Assert
    expect(link.label).toBe('Transactions in the year to date');
    expect(link.href).toBe('/transactions?from=2026-01-01&to=2026-12-06');
  });

  it('says "so far" for All time', () => {
    expect(periodTransactions({ from: '2020-01-01', to: '2026-12-06' }, 'All time').label).toBe(
      'Transactions so far',
    );
  });
});

describe('ALL_TRANSACTIONS', () => {
  it('links to the whole list, unfiltered', () => {
    expect(ALL_TRANSACTIONS).toEqual({ href: '/transactions', label: 'All Transactions' });
  });
});
