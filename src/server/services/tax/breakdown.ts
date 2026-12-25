import type { Account } from '../accounts';
import { sumInChf, type TaxAmount } from './amounts';
import type { CategoryMark } from './tax-groups';

/** One total of the Tax file, at any level. */
export interface TaxTotal {
  /** CHF minor units, signed as booked: a cost is negative, and a refund reduces it. */
  chfMinor: number;
  /** Amounts left out of `chfMinor`, having no FX rate yet. */
  unconvertedCount: number;
}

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

/** Everything amounts can be broken down by, each in the order it is listed in. */
export interface BreakdownNames {
  categories: readonly CategoryMark[];
  accounts: readonly Account[];
}

/** Breaks amounts down by Category, then by Account, leaving out those with no amount. */
export function breakDown(
  amounts: readonly TaxAmount[],
  { categories, accounts }: BreakdownNames,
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
