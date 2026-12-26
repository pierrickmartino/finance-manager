import { owedOf } from '@/lib/mortgages/owed';
import type { TaxBalance, TaxTotal } from '@/server/services/tax';

/**
 * How the Tax file states what was held and owed, on the page and in print. The service signs every
 * balance; the "Debts" heading already says which way the money goes, so a debt carries no minus
 * there (docs/design-system.md, Figures).
 */

type Kind = Pick<TaxBalance, 'kind'>;

const isDebt = ({ kind }: Kind): boolean => kind === 'loan';

/** An amount of this Account as its list states it: what is owed for a loan, else as it is signed. */
export const statedMinor = (account: Kind, minor: number): number =>
  isDebt(account) ? owedOf(minor) : minor;

/** A loan holding money, stated below zero among the debts: a few words have to say why. */
export const isInCredit = (balance: Pick<TaxBalance, 'kind' | 'balanceMinor'>): boolean =>
  isDebt(balance) && balance.balanceMinor > 0;

export const IN_CREDIT = 'In credit: nothing is owed';

/** The total of the debts, as what is owed. */
export const owedTotal = (total: TaxTotal): TaxTotal => ({
  ...total,
  chfMinor: owedOf(total.chfMinor),
});
