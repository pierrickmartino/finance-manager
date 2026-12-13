import { describe, expect, test } from 'vitest';
import { categoryTransactionsHref, groupTransactionsHref } from './category-links';

describe('categoryTransactionsHref', () => {
  test('opens the Transactions list filtered to the Category', () => {
    expect(categoryTransactionsHref('c1')).toBe('/transactions?categoryId=c1');
  });

  test('narrows it to some days, both ends inclusive', () => {
    expect(categoryTransactionsHref('c1', { from: '2025-03-01', to: '2025-03-20' })).toBe(
      '/transactions?from=2025-03-01&to=2025-03-20&categoryId=c1',
    );
  });
});

describe('groupTransactionsHref', () => {
  test('opens the Transactions list filtered to the Category group', () => {
    expect(groupTransactionsHref('g1')).toBe('/transactions?groupId=g1');
  });

  test('narrows it to some days, both ends inclusive', () => {
    expect(groupTransactionsHref('g1', { from: '2025-03-01', to: '2025-03-31' })).toBe(
      '/transactions?from=2025-03-01&to=2025-03-31&groupId=g1',
    );
  });
});
