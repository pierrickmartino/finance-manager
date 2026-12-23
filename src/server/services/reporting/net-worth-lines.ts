import { z } from 'zod';
import { listAccounts, type Account } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { ServiceContext } from '../context';
import type { AssetValues } from '../dated-values';
import { parseInput } from '../errors';
import { loadRateTable, type ChfValue } from '../fx';
import { lifePolicyValuesOn } from '../pension';
import { realEstateValuesOn } from '../real-estate';

/** An Account's balance at the end of one date. */
export interface DatedBalance {
  /** Minor units of the Account's own Currency. */
  balanceMinor: number;
  /** In CHF at that date's FX rate (ADR-0002); null with none. */
  chf: ChfValue | null;
}

export interface AccountLine {
  account: Account;
  /** One per date asked; null while the Account was not open. */
  balances: (DatedBalance | null)[];
}

/** Everything Net worth sums, each on its own, on several dates. */
export interface NetWorthLines {
  accounts: AccountLine[];
  realEstate: AssetValues[];
  lifePolicies: AssetValues[];
}

const linesInput = z.object({
  /** Oldest first. */
  dates: z.array(z.iso.date({ error: 'Date must be a date (YYYY-MM-DD)' })).min(1),
});

/**
 * Every Account (in `listAccounts` order), Real Estate and Life policy with what it was worth at
 * the end of each date: the lines whose sum is Net worth, as `listAccountBalances`,
 * `listRealEstate` and `listLifePolicies` read each on one date. The number of queries does not
 * grow with the number of dates.
 */
export async function listNetWorthLines(
  ctx: ServiceContext,
  input: { dates: string[] },
): Promise<NetWorthLines> {
  const { dates } = parseInput(linesInput, input);
  const [accounts, rates, realEstate, lifePolicies] = await Promise.all([
    listAccounts(ctx),
    loadRateTable(ctx, { from: dates[0]!, to: dates.at(-1)! }),
    realEstateValuesOn(ctx.db, dates),
    lifePolicyValuesOn(ctx.db, dates),
  ]);
  const natives = await nativeBalancesAt(
    ctx.db,
    accounts.flatMap((account) => dates.map((date) => ({ account, date }))),
  );
  return {
    accounts: accounts.map((account, a) => ({
      account,
      balances: dates.map((date, d) => {
        const balanceMinor = natives[a * dates.length + d]!;
        if (!wasOpen(account, date, balanceMinor)) return null;
        return { balanceMinor, chf: rates.toChf(balanceMinor, account.currency, date) };
      }),
    })),
    realEstate,
    lifePolicies,
  };
}

/**
 * Whether the Account existed on the date: from its opening date on, or earlier when a Balance
 * snapshot already gives it a balance. Before then it is not zero but nothing at all.
 */
function wasOpen(account: Account, date: string, balanceMinor: number): boolean {
  const { openingDate, balanceSnapshotDate } = account;
  if (openingDate === null || openingDate <= date) return true;
  return balanceSnapshotDate !== null && balanceMinor !== 0;
}
