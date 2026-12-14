import { addDays, daysBetween } from '@/lib/dates';
import type { RateTable } from '../fx';
import { balanceInChf, sumOrNull } from './chf';
import { trancheBalanceOn, type RepaymentRow, type TrancheBasis } from './tranche-balances';

/**
 * The Effective rate over a Period (GLOSSARY: Effective rate): the Mortgage interest paid divided
 * by the average daily Outstanding balance, annualised by the Period's day count.
 */

const DAYS_PER_YEAR = 365;
const BASIS_POINTS = 10_000;

/** A Tranche's balance at the end of each day of the Period, in its own Currency, oldest first. */
export interface DailyBalances {
  trancheId: string;
  currency: string;
  balances: number[];
}

/** The Period's days, `from` to `to`, both included. */
export function periodDays(range: { from: string; to: string }): string[] {
  const count = daysBetween(range.from, range.to) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, index) => addDays(range.from, index));
}

/**
 * Each Tranche's balance at the end of every day of the Period (ADR-0043): its amount borrowed
 * from its start date less the repayments naming it by then. `repayments` must hold every
 * repayment of the Tranches up to the Period's end.
 */
export function dailyBalances(
  tranches: readonly (TrancheBasis & { currency: string })[],
  repayments: readonly RepaymentRow[],
  range: { from: string; to: string },
): DailyBalances[] {
  const days = periodDays(range);
  return tranches.map((tranche) => {
    const own = repayments.filter((row) => row.trancheId === tranche.id);
    return {
      trancheId: tranche.id,
      currency: tranche.currency,
      balances: days.map((day) => trancheBalanceOn(tranche, own, day)),
    };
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
 * the balances of its loan Accounts (GLOSSARY: Outstanding balance), each day's in CHF at that
 * day's rate. `accounts` holds each loan Account's balance at the end of every day of the Period.
 */
export function mortgageEffectiveRate(
  interestChfMinor: number | null,
  accounts: readonly { currency: string; balances: readonly number[] }[],
  range: { from: string; to: string },
  rates: RateTable,
): number | null {
  if (accounts.length === 0) return null;
  const days = periodDays(range);
  const outstanding = days.map((day, index) =>
    sumOrNull(
      accounts.map(({ balances, currency }) =>
        balanceInChf(rates, balances[index]!, currency, day),
      ),
    ),
  );
  return annualised(interestChfMinor, outstanding);
}
