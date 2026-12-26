import type { Account } from '../accounts';
import { sumInChf, type TaxAmount, type TaxTotal } from './amounts';
import type { CountingNames } from './counted-in';

/** What one Account adds to a Category's total. */
export interface TaxAccountTotal extends TaxTotal {
  id: string;
  name: string;
  /** Two Banks can each hold an Account of the same name. */
  bankName: string;
}

/** A Category's total in the Tax year and the Accounts it adds up, never empty. */
export interface TaxCategoryTotal extends TaxTotal {
  id: string;
  name: string;
  groupName: string;
  accounts: TaxAccountTotal[];
}

/** Breaks amounts down by Category, then by Account, leaving out those with no amount. */
export function breakDown(
  amounts: readonly TaxAmount[],
  { categories, accounts }: Pick<CountingNames, 'categories' | 'accounts'>,
): TaxCategoryTotal[] {
  const byCategory = Map.groupBy(amounts, ({ categoryId }) => categoryId);
  return categories.flatMap(({ id, name, groupName }) => {
    const own = byCategory.get(id);
    if (!own) return [];
    return { id, name, groupName, ...sumInChf(own), accounts: breakDownByAccount(own, accounts) };
  });
}

function breakDownByAccount(
  amounts: readonly TaxAmount[],
  accounts: readonly Account[],
): TaxAccountTotal[] {
  const byAccount = Map.groupBy(amounts, ({ accountId }) => accountId);
  return accounts.flatMap(({ id, name, bankName }) => {
    const own = byAccount.get(id);
    return own ? { id, name, bankName, ...sumInChf(own) } : [];
  });
}
