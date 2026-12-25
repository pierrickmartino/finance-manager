import type { AccountKind } from '../accounts';
import type { ServiceContext } from '../context';
import { listLifePolicies } from '../pension';
import { listRealEstate } from '../real-estate';
import type { AccountInYear, StatementCheck } from './accounts-in-year';
import type { Conversion, TaxRates } from './rates';

/** What an Account held or owed at the end of the Tax year's last day read. */
export interface TaxBalance extends Conversion {
  accountId: string;
  name: string;
  bankName: string;
  kind: AccountKind;
  currency: string;
  /** Minor units of `currency`, signed: money owed is negative. */
  balanceMinor: number;
  /** The date of the Balance snapshot giving the balance; null when it is computed. */
  snapshotDate: string | null;
  /** The Statement balance of that same day, and how the balance differs from it; null when none. */
  statement: StatementCheck | null;
}

function toTaxBalance(
  { account, balanceMinor, snapshotDate }: AccountInYear,
  statement: StatementCheck | null,
  rates: TaxRates,
): TaxBalance {
  const { id, name, bankName, kind, currency } = account;
  return {
    accountId: id,
    name,
    bankName,
    kind,
    currency,
    balanceMinor,
    snapshotDate,
    statement,
    ...rates.convertBalance(balanceMinor, currency),
  };
}

/** The balances and, apart from them, the debts: loan Accounts. A 3a is in neither. */
export interface TaxBalances {
  balances: TaxBalance[];
  debts: TaxBalance[];
}

/** The listed balances and debts, given the Statement balances dated in the year. */
export function readTaxBalances(
  accounts: readonly AccountInYear[],
  statements: readonly StatementCheck[],
  { to, rates }: { to: string; rates: TaxRates },
): TaxBalances {
  const closing = new Map(
    statements.filter(({ date }) => date === to).map((check) => [check.accountId, check]),
  );
  const listed = accounts
    .filter(isDeclared)
    .map((row) => toTaxBalance(row, closing.get(row.account.id) ?? null, rates));
  return {
    balances: listed.filter(({ kind }) => kind !== 'loan'),
    debts: listed.filter(({ kind }) => kind === 'loan'),
  };
}

/** A 3a is not declared as wealth. */
const isDeclared = ({ account }: AccountInYear): boolean => account.kind !== '3a';

/** The Currencies converting the listed balances takes; a zero balance needs no rate. */
export function balanceCurrencies(accounts: readonly AccountInYear[]): string[] {
  return accounts
    .filter((row) => isDeclared(row) && row.balanceMinor !== 0)
    .map(({ account }) => account.currency);
}

/** A Life policy not tied to 3a, declared at its surrender value. */
export interface TaxLifePolicy {
  id: string;
  name: string;
  holderName: string;
  /** CHF minor units. */
  valueMinor: number;
  /** When that value was dated: that day or before. */
  valueDate: string;
}

/** A Real Estate held, named only: its Valuation is the user's own, never its tax value. */
export interface TaxRealEstate {
  id: string;
  name: string;
}

/** What the household held on `date` outside its Accounts. */
export interface TaxHoldings {
  /** Those with a value that day: one not begun or surrendered holds nothing. */
  lifePolicies: TaxLifePolicy[];
  realEstate: TaxRealEstate[];
}

export async function readTaxHoldings(ctx: ServiceContext, date: string): Promise<TaxHoldings> {
  const [policies, realEstate] = await Promise.all([
    listLifePolicies(ctx, { date }),
    listRealEstate(ctx, { date }),
  ]);
  return {
    lifePolicies: policies.flatMap(({ id, name, holderName, isTiedTo3a, valueMinor, valueDate }) =>
      isTiedTo3a || valueMinor === 0 || valueDate === null
        ? []
        : [{ id, name, holderName, valueMinor, valueDate }],
    ),
    realEstate: realEstate
      .filter(({ valueMinor }) => valueMinor > 0)
      .map(({ id, name }) => ({ id, name })),
  };
}
