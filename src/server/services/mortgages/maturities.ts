import type { ServiceContext } from '../context';
import { REPLACED_ON, trancheBalancesOn, type TrancheBasis } from './tranche-balances';
import { TRANCHE_NAME } from './tranches';

/** A Tranche with a Maturity date, its Mortgage, and its balance at the end of a date. */
export interface TrancheMaturity {
  trancheId: string;
  /** The Account's name, with the start date when the Account holds several Tranches. */
  trancheName: string;
  mortgageId: string;
  mortgageName: string;
  maturityDate: string;
  /** In the Tranche's own Currency (negative: owed). */
  balanceMinor: number;
}

type MaturityRow = Omit<TrancheMaturity, 'balanceMinor'> & TrancheBasis;

/**
 * Every Mortgage's Tranches with a Maturity date and their balances at the end of `date`, soonest
 * Maturity date first, in one batched read whatever the number of Mortgages. A SARON Tranche
 * with no Maturity date never matures: it is not listed.
 */
export async function listTrancheMaturities(
  ctx: ServiceContext,
  date: string,
): Promise<TrancheMaturity[]> {
  const terms = await ctx.db.query<MaturityRow>(
    `SELECT tr.id, tr.id AS "trancheId", ${TRANCHE_NAME} AS "trancheName",
            tr.account_id AS "accountId", m.id AS "mortgageId", m.name AS "mortgageName",
            tr.maturity_date AS "maturityDate", tr.start_date AS "startDate",
            tr.amount_borrowed_minor AS "amountBorrowedMinor", ${REPLACED_ON} AS "replacedOn"
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
       JOIN mortgage m ON m.id = tr.mortgage_id
      WHERE tr.maturity_date IS NOT NULL
      ORDER BY tr.maturity_date, lower(m.name), m.name, m.id,
               tr.start_date, tr.created_at, lower(a.name), a.id`,
  );
  const balances = await trancheBalancesOn(ctx.db, terms.rows, date);
  return terms.rows.map((row, index) => ({
    trancheId: row.trancheId,
    trancheName: row.trancheName,
    mortgageId: row.mortgageId,
    mortgageName: row.mortgageName,
    maturityDate: row.maturityDate,
    balanceMinor: balances[index]!,
  }));
}
