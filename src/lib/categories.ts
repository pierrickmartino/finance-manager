/*
 * Category group types and their labels. No schema library here: client components import
 * these, so they must not pull zod into the browser bundle.
 */

export const CATEGORY_GROUP_TYPES = ['income', 'expense', 'capital'] as const;
export type CategoryGroupType = (typeof CATEGORY_GROUP_TYPES)[number];

export const CATEGORY_GROUP_TYPE_LABELS: Record<CategoryGroupType, string> = {
  income: 'Income',
  expense: 'Expense',
  capital: 'Capital',
};
