import type { ServiceContext } from '../context';

/** A Tranche a Transaction or Split line can name as paying Mortgage interest for. */
export interface TrancheChoice {
  /** The Tranche's loan Account. */
  id: string;
  name: string;
  mortgageName: string;
}

/**
 * The Tranches a Transaction in `currency` can name, by Mortgage then as the Mortgage page
 * orders them: Mortgage interest is paid in its Tranche's Currency.
 */
export async function listTrancheChoices(
  ctx: ServiceContext,
  { currency }: { currency: string },
): Promise<TrancheChoice[]> {
  const result = await ctx.db.query<TrancheChoice>(
    `SELECT a.id, a.name, m.name AS "mortgageName"
       FROM tranche tr
       JOIN account a ON a.id = tr.account_id
       JOIN mortgage m ON m.id = tr.mortgage_id
      WHERE a.currency = $1
      ORDER BY lower(m.name), m.id, tr.start_date, tr.created_at, lower(a.name), a.id`,
    [currency],
  );
  return result.rows;
}
