import { listAccounts, type Account } from '../accounts';
import { nativeBalancesAt, type AccountBalance, type DatedAccount } from '../accounts/balances';
import type { ServiceContext } from '../context';
import { loadRateTable } from '../fx';
import { swissToday } from '../fx/dates';
import { lifePolicyTotalsOn, listLifePolicies } from '../pension';
import { listRealEstate, realEstateTotalsOn } from '../real-estate';
import type { ReportTable } from './engine';
import type { ReportHeader } from './headers';
import { periodSpan } from './periods';
import type { TimeAxis } from './query';

/** The single column of the Account balances table. */
export const BALANCE_COLUMN: ReportHeader = {
  key: null,
  label: 'Balance in CHF',
  isPartial: false,
};

/** An archived Account shows only while it still holds money. */
export function isShown(balance: AccountBalance): boolean {
  return balance.account.archivedAt === null || balance.balanceMinor !== 0;
}

/**
 * The day a Net worth point stands for: its period's last day, even when the range stops
 * earlier, or today while the period is still running.
 */
export function netWorthPointDate(key: string, axis: TimeAxis, today: string): string {
  const end = periodSpan(key, axis).to;
  return end > today ? today : end;
}

/** An Account adds nothing before its opening date. */
function isOpenOn(account: Account, date: string): boolean {
  return account.openingDate === null || account.openingDate <= date;
}

/** An Account's balance on a point's date in CHF; null with no FX rate for it. */
interface ValuedBalance extends DatedAccount {
  chfMinor: number | null;
}

/**
 * Every Account open on each date, its balance at the end of that day converted at that
 * day's FX rate (ADR-0002). A zero balance needs no rate.
 */
async function valueBalances(
  ctx: ServiceContext,
  accounts: readonly Account[],
  dates: readonly string[],
): Promise<ValuedBalance[]> {
  if (dates.length === 0) return [];
  const asked: DatedAccount[] = dates.flatMap((date) =>
    accounts.filter((account) => isOpenOn(account, date)).map((account) => ({ account, date })),
  );
  const [balances, rates] = await Promise.all([
    nativeBalancesAt(ctx.db, asked),
    loadRateTable(ctx, { from: dates[0]!, to: dates.at(-1)! }),
  ]);
  return asked.map(({ account, date }, index) => {
    const balanceMinor = balances[index]!;
    const chfMinor =
      balanceMinor === 0
        ? 0
        : (rates.toChf(balanceMinor, account.currency, date)?.amountMinor ?? null);
    return { account, date, chfMinor };
  });
}

/** A Net worth point asked for by its date: a row of the table, valued at the end of `date`. */
export interface NetWorthPoint extends ReportHeader {
  key: string;
  date: string;
}

/**
 * Net worth at each of `points` (oldest first) on every Account (ADR-0014): each Account's
 * balance at the end of the point's date, as the Accounts page computes it, converted at that
 * day's FX rate (ADR-0002), loans counting against it, plus every Real Estate's and Life policy's
 * value on that date, so it steps at each Valuation (ADR-0045) and surrender value (ADR-0048),
 * never at a Pension asset's. One row per point and one column, each
 * row's total its Net worth and the range's value its latest point's (a stock): the trend of a
 * fixed stretch whose points the caller dates, as Analytics' Period does (ADR-0016). With no
 * Account, no points at all. Accounts with no FX rate on a date are left out of that point and
 * counted in `unconvertedCount`.
 */
export async function runNetWorthPoints(
  ctx: ServiceContext,
  axis: TimeAxis,
  points: readonly NetWorthPoint[],
): Promise<ReportTable> {
  const first = points[0]?.date ?? swissToday();
  const last = points.at(-1)?.date ?? first;
  const [accounts, realEstate, lifePolicies] = await Promise.all([
    listAccounts(ctx),
    listRealEstate(ctx, { date: last }),
    listLifePolicies(ctx, { date: last }),
  ]);
  // Nothing to count until an Account, a Real Estate or a Life policy exists (ADR-0045, ADR-0048).
  const isCounting = accounts.length + realEstate.length + lifePolicies.length > 0;
  const shown = isCounting ? points : [];
  const dates = shown.map((point) => point.date);
  const [valued, realEstateTotals, lifePolicyTotals] = await Promise.all([
    valueBalances(ctx, accounts, dates),
    realEstateTotalsOn(ctx.db, dates),
    lifePolicyTotalsOn(ctx.db, dates),
  ]);
  const totals = dates.map((date, index) =>
    valued
      .filter((balance) => balance.date === date)
      .reduce(
        (sum, balance) => sum + (balance.chfMinor ?? 0),
        realEstateTotals[index]! + lifePolicyTotals[index]!,
      ),
  );
  const unconverted = valued.filter((balance) => balance.chfMinor === null);
  return {
    query: {
      dateRange: { kind: 'fixed', from: first, to: last },
      rows: axis,
      columns: null,
      measure: 'sum',
      averagePer: axis,
      filters: {},
      includeCapital: false,
    },
    range: { from: first, to: last },
    partialPeriod: null,
    rows: shown.map(({ key, label, isPartial }) => ({ key, label, isPartial })),
    columns: [BALANCE_COLUMN],
    cells: totals.map((total) => [total]),
    rowTotals: totals,
    columnTotals: [totals.at(-1) ?? null],
    total: totals.at(-1) ?? null,
    unconvertedCount: new Set(unconverted.map(({ account }) => account.id)).size,
  };
}
