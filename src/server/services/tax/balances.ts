import { BASE_CURRENCY } from '@/lib/currency';
import type { TaxYearDates } from '@/lib/tax/year';
import type { AccountKind } from '../accounts';
import type { ServiceContext } from '../context';
import { listLifePolicies } from '../pension';
import { listRealEstate } from '../real-estate';
import type { AccountInYear, AccountsAndStatements, StatementCheck } from './accounts-in-year';
import { sumInChf } from './amounts';
import type { TaxTotal } from './breakdown';
import { loadTaxRates, type Conversion, type TaxRates } from './rates';
import type { TaxFxRates } from './tax-fx-rates';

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

/** A Life policy not tied to 3a, at its surrender value. */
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

/** What the household held and owed at the end of the last day read. A 3a is nowhere in it. */
export interface TaxBalances {
  /** Accounts other than loans. */
  balances: TaxBalance[];
  /** Loan Accounts. */
  debts: TaxBalance[];
  /** Those with a value that day: one not begun, or surrendered, holds nothing. */
  lifePolicies: TaxLifePolicy[];
  realEstate: TaxRealEstate[];
  heldTotals: HeldTotals;
}

/**
 * The total of each list, its amounts rounded to the centime first. There is none over them all:
 * Real Estate has no amount and 3a is left out, so it would pass for a wealth it is not.
 */
export interface HeldTotals {
  balances: TaxTotal;
  debts: TaxTotal;
  lifePolicies: TaxTotal;
}

/** The Tax file's balances, and the Currencies other than CHF that valuing them took. */
export async function readTaxBalances(
  ctx: ServiceContext,
  dates: TaxYearDates,
  { accountsInYear, statements }: AccountsAndStatements,
  taxFxRates: ReadonlyMap<string, TaxFxRates>,
): Promise<TaxBalances & { foreignCurrencies: string[] }> {
  const accounts = accountsInYear.filter(({ account }) => account.kind !== '3a');
  const foreignCurrencies = foreignCurrenciesOf(accounts);
  const [rates, lifePolicies, realEstate] = await Promise.all([
    loadTaxRates(ctx, { ...dates, currencies: foreignCurrencies, taxFxRates }),
    readLifePolicies(ctx, dates.to),
    readRealEstate(ctx, dates.to),
  ]);
  const closing = new Map(
    statements.filter(({ date }) => date === dates.to).map((check) => [check.accountId, check]),
  );
  const listed = accounts.map((row) =>
    toTaxBalance(row, closing.get(row.account.id) ?? null, rates),
  );
  const balances = listed.filter(({ kind }) => kind !== 'loan');
  const debts = listed.filter(({ kind }) => kind === 'loan');
  return {
    balances,
    debts,
    lifePolicies,
    realEstate,
    heldTotals: {
      balances: sumInChf(balances),
      debts: sumInChf(debts),
      lifePolicies: sumInChf(lifePolicies.map(({ valueMinor }) => ({ chfMinor: valueMinor }))),
    },
    foreignCurrencies,
  };
}

/** A zero balance needs no rate, so its Currency is not one of them. */
function foreignCurrenciesOf(accounts: readonly AccountInYear[]): string[] {
  const currencies = accounts
    .filter(({ balanceMinor }) => balanceMinor !== 0)
    .map(({ account }) => account.currency);
  return [...new Set(currencies)].filter((currency) => currency !== BASE_CURRENCY);
}

async function readLifePolicies(ctx: ServiceContext, date: string): Promise<TaxLifePolicy[]> {
  const policies = await listLifePolicies(ctx, { date });
  return policies.flatMap(({ id, name, holderName, isTiedTo3a, valueMinor, valueDate }) =>
    isTiedTo3a || valueMinor === 0 || valueDate === null
      ? []
      : [{ id, name, holderName, valueMinor, valueDate }],
  );
}

async function readRealEstate(ctx: ServiceContext, date: string): Promise<TaxRealEstate[]> {
  const realEstate = await listRealEstate(ctx, { date });
  return realEstate
    .filter(({ valueMinor }) => valueMinor > 0)
    .map(({ id, name }) => ({ id, name }));
}
