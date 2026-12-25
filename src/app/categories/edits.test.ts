import { describe, expect, test } from 'vitest';
import type { Category, CategoryGroup, CategoryGroupType } from '@/server/services/categories';
import { deleteConfirmation, mergeConfirmations, moveConfirmations, periodDays } from './edits';

function group(
  id: string,
  type: CategoryGroupType,
  names: string[] = [],
  transactionCount = 0,
): CategoryGroup {
  return {
    id,
    name: id,
    type,
    sort: 0,
    categories: names.map((name) => ({
      id: `c-${name}`,
      groupId: id,
      groupName: id,
      groupType: type,
      name,
      sort: 0,
      taxGroupId: null,
      transactionCount,
    })),
  };
}

const food = group('Food', 'expense', ['Groceries', 'Restaurants'], 11);
const housing = group('Housing', 'expense', ['Rent']);
const salary = group('Salary', 'income', ['Wages']);
const groups = [salary, food, housing];
const categories = groups.flatMap((g) => g.categories);
const groceries = food.categories[0] as Category;

describe('moveConfirmations', () => {
  test('asks only before a move into a group of another type, naming both types', () => {
    expect(moveConfirmations(groceries, groups)).toEqual({
      Salary:
        'Move "Groceries" to Salary, an Income group? Its Transactions then count as Income instead of Expense.',
    });
  });

  test('names a Capital group with its article', () => {
    const savings = group('Savings', 'capital');
    expect(moveConfirmations(groceries, [food, savings]).Savings).toMatch(
      /^Move "Groceries" to Savings, a Capital group\?/,
    );
  });
});

describe('mergeConfirmations', () => {
  test('names the target and how many Transactions move, for every other Category', () => {
    const messages = mergeConfirmations(groceries, categories);
    expect(Object.keys(messages)).toEqual(['c-Wages', 'c-Restaurants', 'c-Rent']);
    expect(messages['c-Rent']).toBe(
      'Move 11 Transactions of "Groceries" to Housing › Rent and delete "Groceries"?',
    );
  });

  test('warns when the target is of another type', () => {
    expect(mergeConfirmations(groceries, categories)['c-Wages']).toBe(
      'Move 11 Transactions of "Groceries" to Salary › Wages and delete "Groceries"? They then count as Income instead of Expense.',
    );
  });
});

describe('a Category marked with a Tax group', () => {
  const marked = { ...groceries, taxGroupId: 'tax-1' };

  test('says before a merge that the mark is lost, when the target has none', () => {
    expect(mergeConfirmations(marked, categories)['c-Rent']).toBe(
      'Move 11 Transactions of "Groceries" to Housing › Rent and delete "Groceries"? Its Tax group mark is lost: its Transactions then count in no Tax group.',
    );
  });

  test('says that the target’s Tax group counts them, when it differs', () => {
    const rent = { ...(housing.categories[0] as Category), taxGroupId: 'tax-2' };
    expect(mergeConfirmations(marked, [rent])['c-Rent']).toBe(
      'Move 11 Transactions of "Groceries" to Housing › Rent and delete "Groceries"? Its Tax group mark is lost: its Transactions then count in the Tax group of "Rent".',
    );
  });

  test('says nothing of it when both have the same Tax group', () => {
    const rent = { ...(housing.categories[0] as Category), taxGroupId: 'tax-1' };
    expect(mergeConfirmations(marked, [rent])['c-Rent']).toMatch(/delete "Groceries"\?$/);
  });

  test('says before deleting it that the mark is lost, and only then', () => {
    expect(deleteConfirmation(marked)).toBe('Delete "Groceries"? Its Tax group mark is lost.');
    expect(deleteConfirmation(groceries)).toBe('Delete "Groceries"?');
  });
});

describe('periodDays', () => {
  test('spans the first Interval’s first day to the last one’s last day', () => {
    const intervals = [
      { from: '2025-12-14', to: '2025-12-31' },
      { from: '2026-01-01', to: '2026-01-31' },
    ];
    expect(periodDays(intervals)).toEqual({ from: '2025-12-14', to: '2026-01-31' });
  });

  test('is undefined with no Interval', () => {
    expect(periodDays([])).toBeUndefined();
  });
});
