import { addDays, daysBetween } from '@/lib/dates';
import { listAccounts } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { ServiceContext } from '../context';
import type { RateTable } from '../fx';
import { balanceInChf, sumOrNull } from './chf';

/**
 * The Effective rate over a Period (GLOSSARY: Effective rate): the Mortgage interest paid divided
 * by the average daily Outstanding balance, annualised by the Period's day count.
 */

const DAYS_PER_YEAR = 365;
const BASIS_POINTS = 10_000;

/** A Tranche's balance at the end of each day of the Period, in its own Currency, oldest first. */
export interface DailyBalances {
  accountId: string;
  currency: string;
  balances: number[];
}

/** The Period's days, `from` to `to`, both included. */
function periodDays(range: { from: string; to: string }): string[] {
  const count = daysBetween(range.from, range.to) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, index) => addDays(range.from, index));
}

/** `start` plus each of `amounts` in turn: the total after each one. */
function runningTotals(start: number, amounts: readonly number[]): number[] {
  return amounts.reduce<number[]>(
    (totals, amount) => [...totals, (totals.at(-1) ?? start) + amount],
    [],
  );
}

/**
 * Each Tranche's balance at the end of every day of the Period: its balance the day before,
 * then what each day books on it, its opening balance included on the opening date.
 */
export async function loadDailyBalances(
  ctx: ServiceContext,
  tranches: readonly { accountId: string; currency: string }[],
  range: { from: string; to: string },
): Promise<DailyBalances[]> {
  if (tranches.length === 0) return [];
  const days = periodDays(range);
  const ids = tranches.map((tranche) => tranche.accountId);
  const [accounts, movements] = await Promise.all([
    listAccounts(ctx),
    ctx.db.query<{ accountId: string; bookingDate: string; sumMinor: number }>(
      `SELECT account_id AS "accountId", to_char(booking_date, 'YYYY-MM-DD') AS "bookingDate",
              sum(amount_minor)::bigint AS "sumMinor"
         FROM "transaction"
        WHERE account_id = ANY($1::uuid[]) AND booking_date BETWEEN $2 AND $3
        GROUP BY account_id, booking_date`,
      [ids, range.from, range.to],
    ),
  ]);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const owned = tranches.map((tranche) => ({
    tranche,
    account: accountById.get(tranche.accountId)!,
  }));
  const before = await nativeBalancesAt(
    ctx.db,
    owned.map(({ account }) => ({ account, date: addDays(range.from, -1) })),
  );
  return owned.map(({ tranche, account }, index) => {
    const booked = new Map(
      movements.rows
        .filter((movement) => movement.accountId === tranche.accountId)
        .map((movement) => [movement.bookingDate, Number(movement.sumMinor)]),
    );
    const opening = (day: string) =>
      account.openingDate === day ? account.openingBalanceMinor : 0;
    const booking = days.map((day) => (booked.get(day) ?? 0) + opening(day));
    const balances = runningTotals(before[index]!, booking);
    return { accountId: tranche.accountId, currency: tranche.currency, balances };
  });
}

/**
 * Interest over the Period's average balance, as a yearly rate in basis points; null when the
 * average balance owes nothing, or when either figure is unknown.
 */
function annualised(
  interestMinor: number | null,
  dailyBalances: readonly (number | null)[],
): number | null {
  if (interestMinor === null || dailyBalances.length === 0) return null;
  if (dailyBalances.some((balance) => balance === null)) return null;
  const average =
    (dailyBalances as number[]).reduce((sum, balance) => sum + balance, 0) / dailyBalances.length;
  // A Tranche owes a negative balance: nothing owed on average leaves nothing to rate.
  if (average >= 0) return null;
  const yearly = (interestMinor / -average) * (DAYS_PER_YEAR / dailyBalances.length);
  return Math.round(yearly * BASIS_POINTS);
}

/** A Tranche's Effective rate: its interest over its average balance, in its own Currency. */
export function trancheEffectiveRate(interestMinor: number, daily: DailyBalances): number | null {
  return annualised(interestMinor, daily.balances);
}

/**
 * The Mortgage's Effective rate: all its interest in CHF over its average Outstanding balance,
 * each day's balances in CHF at that day's rate.
 */
export function mortgageEffectiveRate(
  interestChfMinor: number | null,
  tranches: readonly DailyBalances[],
  range: { from: string; to: string },
  rates: RateTable,
): number | null {
  if (tranches.length === 0) return null;
  const days = periodDays(range);
  const outstanding = days.map((day, index) =>
    sumOrNull(
      tranches.map(({ balances, currency }) =>
        balanceInChf(rates, balances[index]!, currency, day),
      ),
    ),
  );
  return annualised(interestChfMinor, outstanding);
}
