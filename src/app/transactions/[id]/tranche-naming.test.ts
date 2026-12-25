import { describe, expect, it } from 'vitest';
import type { CategoryGroup } from '@/server/services/categories';
import { canNameTranche, namedTrancheLabel, trancheField } from './tranche-naming';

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
    taxGroupId: null,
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

describe('the field naming a Tranche', () => {
  const groups = [group('Housing', 'expense', ['interest']), group('Moves', 'capital', ['moves'])];
  const choice = (id: string, accountId: string) => ({
    id,
    name: id,
    accountId,
    mortgageName: 'Home',
  });
  const tranches = [choice('a', 'loan'), choice('b', 'loan'), choice('c', 'other loan')];

  it('offers every Tranche as Mortgage interest under an Expense Category', () => {
    expect(trancheField(groups, 'interest', 'current', tranches)).toEqual({
      label: 'Mortgage interest for',
      tranches,
    });
  });

  it("offers a loan Account's line the Tranches it holds, as the one it repays", () => {
    expect(trancheField(groups, '', 'loan', tranches)).toEqual({
      label: 'Repays Tranche',
      tranches: [tranches[0], tranches[1]],
    });
    expect(trancheField(groups, 'moves', 'loan', tranches)?.label).toBe('Repays Tranche');
  });

  it('is not offered elsewhere', () => {
    expect(trancheField(groups, 'moves', 'current', tranches)).toBeNull();
    expect(trancheField(groups, 'interest', 'current', [])).toBeNull();
  });

  it('says whether a named Tranche is repaid or paid interest for', () => {
    expect(namedTrancheLabel(tranches[0]!, 'loan')).toBe('Repays Tranche');
    expect(namedTrancheLabel(tranches[2]!, 'current')).toBe('Mortgage interest for');
  });
});
