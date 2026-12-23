import { z } from 'zod';
import { nextMaturity } from '@/lib/mortgages/timeline';
import { listAccounts, type Account } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';
import { loadRateTable } from '../fx';
import { listRealEstate, type RealEstateValue } from '../real-estate';
import { balanceInChf, sumOrNull } from './chf';
import { equityAndLoanToValue } from './real-estate-summary';
import { isClosedOn, monthsUntil, type TrancheRow } from './summary';
import { REPLACED_ON, trancheBalancesOn } from './tranche-balances';
import { TRANCHE_COLUMNS, TRANCHE_NAME, type TrancheTerms } from './tranches';

/** The open Tranche of a Mortgage maturing soonest after the date. */
export interface NextMaturity {
  /** The Account's name, with the start date when the Account holds several Tranches. */
  trancheName: string;
  maturityDate: string;
  /** Whole months from the date to the Maturity date, 0 once under a month. */
  monthsLeft: number;
}

/** An open Tranche as the Mortgages page lists it, on a date. */
export interface TrancheOverview extends Pick<
  TrancheTerms,
  'id' | 'rateType' | 'rateBasisPoints' | 'maturityDate'
> {
  /** The Account's name, with the start date when the Account holds several Tranches. */
  name: string;
  /** Whole months from the date to the Maturity date, 0 once under a month; null without one. */
  monthsLeft: number | null;
  /** Its balance in CHF (negative: owed); null when no rate is known by the date. */
  chfBalanceMinor: number | null;
}

/** A Mortgage as the Mortgages page lists it, on a date. */
export interface MortgageOverview {
  id: string;
  name: string;
  /** Its Tranches not repaid to zero by the date, by start date, then as added. */
  tranches: TrancheOverview[];
  /**
   * What of its loan Accounts' balances no Tranche accounts for, in CHF (negative: owed): with
   * the Tranches it adds up to the Outstanding balance. Null when one has no rate to CHF.
   */
  notInTrancheMinor: number | null;
  /** Its loan Accounts' balances in CHF (negative: owed); null when one has no rate to CHF. */
  outstandingBalanceMinor: number | null;
  /** The Outstanding balance plus its Pledged 3a balances in CHF; null when one has no rate. */
  netDebtMinor: number | null;
  /** Null when no open Tranche has a Maturity date ahead. */
  nextMaturity: NextMaturity | null;
}

/** A Real Estate on a date, with its Equity, Loan-to-value and the Mortgages secured on it. */
export interface RealEstateOverview extends RealEstateValue {
  /** Its value less its Mortgages' Outstanding balances; null when one of them is unknown. */
  equityMinor: number | null;
  /** Its Mortgages' Outstanding balance as a share of its value; null with no value or rate. */
  loanToValue: number | null;
  /** By name. */
  mortgages: MortgageOverview[];
}

/** The household's Real Estate and Mortgages together, on a date. */
export interface MortgagesTotals {
  /** Every Real Estate's value on the date: a sold one's is zero. */
  valueMinor: number;
  /** Every Mortgage's Outstanding balance, a Mortgage naming no Real Estate included. */
  outstandingBalanceMinor: number | null;
  /** Every Mortgage's Net debt. */
  netDebtMinor: number | null;
  /**
   * The Outstanding balance of the Mortgages secured on Real Estate as a share of the Real
   * Estate's value; null with no value, or when an Outstanding balance is unknown.
   */
  loanToValue: number | null;
}

/** What the Mortgages page shows: each Real Estate with its Mortgages, and their totals. */
export interface MortgagesOverview {
  date: string;
  /** By name. */
  realEstate: RealEstateOverview[];
  /** Mortgages created before a Mortgage named its Real Estate, by name. */
  unsecured: MortgageOverview[];
  totals: MortgagesTotals;
}

const overviewInput = z.object({
  date: z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' }),
});

interface MortgageRow {
  id: string;
  name: string;
  realEstateId: string | null;
}

/** Every Mortgage's Tranches, by start date, then as added. */
async function loadAllTranches(ctx: ServiceContext): Promise<TrancheRow[]> {
  const result = await ctx.db.query<TrancheRow>(
    `SELECT ${TRANCHE_COLUMNS}, ${REPLACED_ON} AS "replacedOn", ${TRANCHE_NAME} AS name
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
      ORDER BY tr.start_date, tr.created_at, lower(a.name), a.id`,
  );
  return result.rows;
}

/** An Account's balance on a date, and the conversion of its Currency to CHF then. */
interface AccountOnDate {
  balanceMinor: number;
  toChf: (minor: number) => number | null;
}

/** Each Account among `ids` on `date`, keyed by id, every balance read at once. */
async function accountsOn(
  ctx: ServiceContext,
  ids: ReadonlySet<string>,
  date: string,
): Promise<Map<string, AccountOnDate>> {
  const [accounts, rates] = await Promise.all([
    listAccounts(ctx),
    loadRateTable(ctx, { from: date, to: date }),
  ]);
  const read: Account[] = accounts.filter((account) => ids.has(account.id));
  const balances = await nativeBalancesAt(
    ctx.db,
    read.map((account) => ({ account, date })),
  );
  return new Map(
    read.map((account, index) => [
      account.id,
      {
        balanceMinor: balances[index]!,
        toChf: (minor) => balanceInChf(rates, minor, account.currency, date),
      },
    ]),
  );
}

type TrancheOnDate = TrancheRow & { balanceMinor: number; isClosed: boolean };

/** A Mortgage's figures on `date`, from its own Tranches and its Pledged 3a Accounts. */
function overviewMortgage(
  mortgage: MortgageRow,
  own: readonly TrancheOnDate[],
  pledgedAccounts: readonly string[],
  accounts: ReadonlyMap<string, AccountOnDate>,
  date: string,
): MortgageOverview & { realEstateId: string | null } {
  const chfBalance = (id: string) => {
    const { balanceMinor, toChf } = accounts.get(id)!;
    return toChf(balanceMinor);
  };
  const loanAccounts = [...new Set(own.map((tranche) => tranche.accountId))];
  const outstandingBalanceMinor = sumOrNull(loanAccounts.map(chfBalance));
  const next = nextMaturity(own, date);
  return {
    ...mortgage,
    tranches: own
      .filter((tranche) => !tranche.isClosed)
      .map(({ id, name, rateType, rateBasisPoints, maturityDate, accountId, balanceMinor }) => ({
        id,
        name,
        rateType,
        rateBasisPoints,
        maturityDate,
        monthsLeft: maturityDate === null ? null : monthsUntil(date, maturityDate),
        chfBalanceMinor: accounts.get(accountId)!.toChf(balanceMinor),
      })),
    notInTrancheMinor: sumOrNull(
      loanAccounts.map((id) => {
        const { balanceMinor, toChf } = accounts.get(id)!;
        const inTranches = own
          .filter((tranche) => tranche.accountId === id)
          .reduce((total, tranche) => total + tranche.balanceMinor, 0);
        return toChf(balanceMinor - inTranches);
      }),
    ),
    outstandingBalanceMinor,
    netDebtMinor: sumOrNull([outstandingBalanceMinor, ...pledgedAccounts.map(chfBalance)]),
    nextMaturity:
      next === null
        ? null
        : {
            trancheName: next.name,
            maturityDate: next.maturityDate!,
            monthsLeft: monthsUntil(date, next.maturityDate!),
          },
  };
}

/** Each Mortgage's figures on `date`, from its Tranches and its Pledged 3a. */
async function overviewMortgages(
  ctx: ServiceContext,
  date: string,
): Promise<(MortgageOverview & { realEstateId: string | null })[]> {
  const [mortgages, tranches, pledges] = await Promise.all([
    ctx.db.query<MortgageRow>(
      `SELECT id, name, real_estate_id AS "realEstateId" FROM mortgage
        ORDER BY lower(name), name, id`,
    ),
    loadAllTranches(ctx),
    ctx.db.query<{ mortgageId: string; accountId: string }>(
      `SELECT mortgage_id AS "mortgageId", account_id AS "accountId" FROM pledge`,
    ),
  ]);
  const accountIds = new Set([
    ...tranches.map((tranche) => tranche.accountId),
    ...pledges.rows.map((pledge) => pledge.accountId),
  ]);
  const [trancheBalances, accounts] = await Promise.all([
    trancheBalancesOn(ctx.db, tranches, date),
    accountsOn(ctx, accountIds, date),
  ]);
  const withState = tranches.map((tranche, index) => ({
    ...tranche,
    balanceMinor: trancheBalances[index]!,
    isClosed: isClosedOn(tranche, trancheBalances[index]!, date),
  }));

  return mortgages.rows.map((mortgage) =>
    overviewMortgage(
      mortgage,
      withState.filter((tranche) => tranche.mortgageId === mortgage.id),
      pledges.rows
        .filter((pledge) => pledge.mortgageId === mortgage.id)
        .map((pledge) => pledge.accountId),
      accounts,
      date,
    ),
  );
}

function totalsOf(
  realEstate: readonly RealEstateOverview[],
  all: readonly MortgageOverview[],
): MortgagesTotals {
  const valueMinor = realEstate.reduce((total, item) => total + item.valueMinor, 0);
  const securedMinor = sumOrNull(
    realEstate.flatMap((item) => item.mortgages.map((m) => m.outstandingBalanceMinor)),
  );
  return {
    valueMinor,
    outstandingBalanceMinor: sumOrNull(all.map((mortgage) => mortgage.outstandingBalanceMinor)),
    netDebtMinor: sumOrNull(all.map((mortgage) => mortgage.netDebtMinor)),
    // 0 - owed, not -owed: nothing owed reads as 0, never -0.
    loanToValue: securedMinor === null || valueMinor === 0 ? null : (0 - securedMinor) / valueMinor,
  };
}

/**
 * Every Real Estate on `date`, by name, each with its Equity, Loan-to-value and the Mortgages
 * secured on it with their Outstanding balance, Net debt and next Maturity date, then their
 * totals: a fixed number of reads whatever the number of Mortgages.
 */
export async function listMortgagesOverview(
  ctx: ServiceContext,
  input: { date: string },
): Promise<MortgagesOverview> {
  const { date } = parseInput(overviewInput, input);
  const [values, mortgages] = await Promise.all([
    listRealEstate(ctx, { date }),
    overviewMortgages(ctx, date),
  ]);
  const strip = ({ realEstateId: _realEstateId, ...mortgage }: (typeof mortgages)[number]) =>
    mortgage;
  const realEstate = values.map((value): RealEstateOverview => {
    const secured = mortgages.filter((mortgage) => mortgage.realEstateId === value.id).map(strip);
    return {
      ...value,
      ...equityAndLoanToValue(value.valueMinor, secured),
      mortgages: secured,
    };
  });
  const unsecured = mortgages.filter((mortgage) => mortgage.realEstateId === null).map(strip);
  return { date, realEstate, unsecured, totals: totalsOf(realEstate, mortgages.map(strip)) };
}
