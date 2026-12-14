import type { CategoryGroup } from '@/server/services/categories';

/**
 * Whether a Transaction or Split line under `categoryId` may name a Tranche: only Mortgage
 * interest does, and Mortgage interest is in an Expense Category (GLOSSARY: Borrowing).
 */
export function canNameTranche(groups: readonly CategoryGroup[], categoryId: string): boolean {
  if (categoryId === '') return false;
  return groups.some(
    (group) =>
      group.type === 'expense' && group.categories.some((category) => category.id === categoryId),
  );
}
