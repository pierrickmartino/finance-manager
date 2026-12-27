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

/** The average of the daily balances; null with no day, or when one is unknown. */
function averageOf(dailyBalances: readonly (number | null)[]): number | null {
  const total = sumOrNull(dailyBalances);
  return total === null || dailyBalances.length === 0 ? null : total / dailyBalances.length;
}

/**
 * Interest over an average balance of `days` days, as a yearly rate in basis points; null when the
 * average balance owes nothing, or when either figure is unknown.
 */
function annualised(
  interestMinor: number | null,
  average: number | null,
  days: number,
): number | null {
  if (interestMinor === null || average === null) return null;
  // A Tranche owes a negative balance: nothing owed on average leaves nothing to rate.
  if (average >= 0) return null;
  const yearly = (interestMinor / -average) * (DAYS_PER_YEAR / days);
  return Math.round(yearly * BASIS_POINTS);
}

/** A Tranche's Effective rate: its interest over its average balance, in its own Currency. */
export function trancheEffectiveRate(interestMinor: number, daily: DailyBalances): number | null {
  return annualised(interestMinor, averageOf(daily.balances), daily.balances.length);
}

/** Each loan Account's balance at the end of every day of a Period, in its own Currency. */
type AccountDaily = readonly { currency: string; balances: readonly number[] }[];

/**
 * The average Outstanding balance over the Period (negative: owed): the loan Accounts' balances
 * (GLOSSARY: Outstanding balance), each day's in CHF at that day's rate; null with no Account, or
 * when a day's balance has no rate.
 */
export function averageOutstanding(
  accounts: AccountDaily,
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
  return averageOf(outstanding);
}

/** An Effective rate from interest in CHF and the average Outstanding balance it was paid on. */
export function effectiveRateOf(
  interestChfMinor: number | null,
  average: number | null,
  range: { from: string; to: string },
): number | null {
  return annualised(interestChfMinor, average, periodDays(range).length);
}

/** The Mortgage's Effective rate: all its interest in CHF over its average Outstanding balance. */
export function mortgageEffectiveRate(
  interestChfMinor: number | null,
  accounts: AccountDaily,
  range: { from: string; to: string },
  rates: RateTable,
): number | null {
  return effectiveRateOf(interestChfMinor, averageOutstanding(accounts, range, rates), range);
}
