import { listAccounts } from '../accounts';
import { nativeBalancesAt } from '../accounts/balances';
import type { ServiceContext } from '../context';

/** A Tranche with a Maturity date, its Mortgage, and its balance at the end of a date. */
export interface TrancheMaturity {
  accountId: string;
  accountName: string;
  mortgageId: string;
  mortgageName: string;
  maturityDate: string;
  /** In the Tranche's own Currency (negative: owed). */
  balanceMinor: number;
}

/**
 * Every Mortgage's Tranches with a Maturity date and their balances at the end of `date`, soonest
 * Maturity date first, in one batched read whatever the number of Mortgages. A SARON Tranche
 * with no Maturity date never matures: it is not listed.
 */
export async function listTrancheMaturities(
  ctx: ServiceContext,
  date: string,
): Promise<TrancheMaturity[]> {
  const [terms, accounts] = await Promise.all([
    ctx.db.query<Omit<TrancheMaturity, 'balanceMinor'>>(
      `SELECT tr.account_id AS "accountId", a.name AS "accountName", m.id AS "mortgageId",
              m.name AS "mortgageName", tr.maturity_date AS "maturityDate"
         FROM tranche tr
         JOIN account a ON a.id = tr.account_id
         JOIN mortgage m ON m.id = tr.mortgage_id
        WHERE tr.maturity_date IS NOT NULL
        ORDER BY tr.maturity_date, lower(m.name), m.name, m.id,
                 tr.start_date, tr.created_at, lower(a.name), a.id`,
    ),
    listAccounts(ctx),
  ]);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const balances = await nativeBalancesAt(
    ctx.db,
    terms.rows.map((row) => ({ account: accountById.get(row.accountId)!, date })),
  );
  return terms.rows.map((row, index) => ({ ...row, balanceMinor: balances[index]! }));
}
