import type { ServiceContext } from '../context';

/** A loan Account holding a Tranche of a Mortgage. */
export interface MortgageAccount {
  accountId: string;
  mortgageId: string;
  /** Whether its Mortgage names a Real Estate, and so counts in Equity and Loan-to-value. */
  isSecured: boolean;
}

/**
 * The loan Accounts the Mortgages' Outstanding balances are read from, once per Mortgage: what
 * tells them from a car loan, which no Mortgage holds.
 */
export async function listMortgageAccounts(ctx: ServiceContext): Promise<MortgageAccount[]> {
  const result = await ctx.db.query<MortgageAccount>(
    `SELECT DISTINCT tr.account_id AS "accountId", m.id AS "mortgageId",
            m.real_estate_id IS NOT NULL AS "isSecured"
       FROM tranche tr
       JOIN mortgage m ON m.id = tr.mortgage_id
      ORDER BY m.id, tr.account_id`,
  );
  return result.rows;
}
