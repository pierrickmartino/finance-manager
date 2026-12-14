import { describe, expect, it } from 'vitest';
import type { CategoryGroup } from '@/server/services/categories';
import { canNameTranche } from './tranche-naming';

const group = (id: string, type: CategoryGroup['type'], categoryIds: string[]): CategoryGroup => ({
  id,
  name: id,
  type,
  sort: 0,
  categories: categoryIds.map((categoryId, sort) => ({
    id: categoryId,
    groupId: id,
    groupName: id,
    groupType: type,
    name: categoryId,
    sort,
    transactionCount: 0,
  })),
});

describe('naming a Tranche', () => {
  const groups = [group('Housing', 'expense', ['interest']), group('Pay', 'income', ['salary'])];

  it('is offered only for a Category in an Expense group', () => {
    expect(canNameTranche(groups, 'interest')).toBe(true);
    expect(canNameTranche(groups, 'salary')).toBe(false);
    expect(canNameTranche(groups, '')).toBe(false);
    expect(canNameTranche(groups, 'unknown')).toBe(false);
  });
});
