import type { CategoryGroup } from '@/server/services/categories';
import type { TrancheChoice } from '@/server/services/mortgages';

/**
 * Whether a Transaction or Split line under `categoryId` may name a Tranche as Mortgage interest:
 * Mortgage interest is in an Expense Category (GLOSSARY: Borrowing).
 */
export function canNameTranche(groups: readonly CategoryGroup[], categoryId: string): boolean {
  if (categoryId === '') return false;
  return groups.some(
    (group) =>
      group.type === 'expense' && group.categories.some((category) => category.id === categoryId),
  );
}

export const INTEREST_LABEL = 'Mortgage interest for';
export const REPAYS_LABEL = 'Repays Tranche';

/** The field naming a Tranche on a line: its label and the Tranches it offers. */
export interface TrancheField {
  label: typeof INTEREST_LABEL | typeof REPAYS_LABEL;
  tranches: readonly TrancheChoice[];
}

/**
 * The field naming a Tranche on a line of the Account `accountId`, under `categoryId`; null when
 * the line can name none. Mortgage interest, in an Expense Category, may name any Tranche; any
 * other line only a Tranche its own loan Account holds, as the Principal repayment it is.
 */
export function trancheField(
  groups: readonly CategoryGroup[],
  categoryId: string,
  accountId: string,
  tranches: readonly TrancheChoice[],
): TrancheField | null {
  if (tranches.length === 0) return null;
  if (canNameTranche(groups, categoryId)) return { label: INTEREST_LABEL, tranches };
  const held = tranches.filter((tranche) => tranche.accountId === accountId);
  return held.length > 0 ? { label: REPAYS_LABEL, tranches: held } : null;
}

/** What a line of the Account `accountId` says of the Tranche it names: repaid, or interest. */
export function namedTrancheLabel(
  tranche: Pick<TrancheChoice, 'accountId'>,
  accountId: string,
): TrancheField['label'] {
  return tranche.accountId === accountId ? REPAYS_LABEL : INTEREST_LABEL;
}
