import { describe, expect, test } from 'vitest';
import type { Category, CategoryGroup, CategoryGroupType } from '@/server/services/categories';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import {
  categoryTotalText,
  groupsByType,
  selectCategory,
  selectGroup,
  sparklineIntervals,
  usagePercent,
} from './view';

function category(name: string, transactionCount: number): Category {
  return {
    id: `c-${name}`,
    groupId: 'g',
    groupName: 'G',
    groupType: 'expense',
    name,
    sort: 0,
    transactionCount,
  };
}

function group(id: string, type: CategoryGroupType, categories: Category[] = []): CategoryGroup {
  return { id, name: id, type, sort: 0, categories };
}

describe('selectGroup', () => {
  const groups = [group('a', 'income'), group('b', 'expense')];

  test('returns the group named in the URL', () => {
    expect(selectGroup(groups, 'b')?.id).toBe('b');
  });

  test('falls back to the first group when none is named', () => {
    expect(selectGroup(groups, undefined)?.id).toBe('a');
  });

  test('falls back to the first group when the named one no longer exists', () => {
    expect(selectGroup(groups, 'deleted')?.id).toBe('a');
  });

  test('returns nothing when there are no groups', () => {
    expect(selectGroup([], 'a')).toBeUndefined();
  });
});

describe('groupsByType', () => {
  test('sections groups as Income, Expense, Capital, keeping their order', () => {
    const groups = [
      group('rent', 'expense'),
      group('house', 'capital'),
      group('salary', 'income'),
      group('food', 'expense'),
    ];

    const sections = groupsByType(groups);

    expect(sections.map((section) => section.type)).toEqual(['income', 'expense', 'capital']);
    expect(sections[1]!.groups.map((g) => g.id)).toEqual(['rent', 'food']);
  });

  test('leaves out types without groups', () => {
    expect(groupsByType([group('food', 'expense')]).map((section) => section.type)).toEqual([
      'expense',
    ]);
  });
});

describe('usagePercent', () => {
  test('is the share of the busiest Category', () => {
    expect(usagePercent(5, 20)).toBe(25);
  });

  test('is zero when no Category has Transactions', () => {
    expect(usagePercent(0, 0)).toBe(0);
  });
});

describe('categoryTotalText', () => {
  const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

  test('shows a Category total in CHF, signed as booked', () => {
    expect(categoryTotalText(-123456, fmt)).toBe(fmt.amount(-123456, { currency: 'CHF' }));
  });

  test('shows a dash when nothing was booked in the Period', () => {
    expect(categoryTotalText(null, fmt)).toBe('—');
  });
});

describe('sparklineIntervals', () => {
  const intervals = [
    {
      key: 'a',
      label: 'a',
      from: 'a',
      to: 'a',
      valueMinor: -500,
      isPartial: false,
      isToDate: false,
    },
    { key: 'b', label: 'b', from: 'b', to: 'b', valueMinor: 200, isPartial: true, isToDate: true },
  ];

  test('keeps an Expense group as booked: its sparkline draws money out up', () => {
    expect(sparklineIntervals('expense', intervals).map((i) => i.valueMinor)).toEqual([-500, 200]);
  });

  test('turns an Income group over, so money in rises', () => {
    expect(sparklineIntervals('income', intervals)).toEqual([
      { valueMinor: 500, isPartial: false, isToDate: false },
      { valueMinor: -200, isPartial: true, isToDate: true },
    ]);
  });
});

describe('selectCategory', () => {
  const food = group('food', 'expense', [category('Groceries', 1), category('Restaurants', 2)]);

  test('returns the Category the URL names, when it is in the group', () => {
    expect(selectCategory(food, 'c-Restaurants')?.name).toBe('Restaurants');
  });

  test('returns none when the URL names none, or one of another group', () => {
    expect(selectCategory(food, undefined)).toBeUndefined();
    expect(selectCategory(food, 'c-Elsewhere')).toBeUndefined();
  });
});
