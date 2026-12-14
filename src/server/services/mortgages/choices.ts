import type { ServiceContext } from '../context';
import { TRANCHE_NAME } from './tranches';

/**
 * A Tranche a Transaction or Split line can name: one it repays, on the Tranche's loan Account,
 * or pays Mortgage interest for.
 */
export interface TrancheChoice {
  id: string;
  /** The Account's name, with the start date when the Account holds several Tranches. */
  name: string;
  /** The loan Account holding it. */
  accountId: string;
  mortgageName: string;
}

/**
 * The Tranches a Transaction in `currency` can name, by Mortgage then as the Mortgage page
 * orders them: Mortgage interest is paid in its Tranche's Currency, and a repayment is in it.
 */
export async function listTrancheChoices(
  ctx: ServiceContext,
  { currency }: { currency: string },
): Promise<TrancheChoice[]> {
  const result = await ctx.db.query<TrancheChoice>(
    `SELECT tr.id, ${TRANCHE_NAME} AS name, a.id AS "accountId", m.name AS "mortgageName"
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
       JOIN mortgage m ON m.id = tr.mortgage_id
      WHERE a.currency = $1
      ORDER BY lower(m.name), m.id, tr.start_date, tr.created_at, lower(a.name), a.id`,
    [currency],
  );
  return result.rows;
}
