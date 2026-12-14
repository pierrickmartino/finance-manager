import type { Queryable } from '@/server/db/client';

/** One Transaction's Mortgage interest for one Tranche: a cost, positive (a refund negative). */
export interface InterestRow {
  id: string;
  /** The Tranche's loan Account. */
  accountId: string;
  bookingDate: string;
  amountMinor: number;
}

/**
 * The Mortgage interest paid for the Mortgage's Tranches from `from` to `to`, by booking date
 * (cash basis), newest first: each Transaction, or the sum of its Split lines, under an Expense
 * Category naming a Tranche (GLOSSARY: Mortgage interest). One row per Transaction and Tranche.
 */
export async function loadMortgageInterest(
  db: Queryable,
  mortgageId: string,
  range: { from: string; to: string },
): Promise<InterestRow[]> {
  const result = await db.query<InterestRow>(
    `WITH named AS (
       SELECT t.id AS transaction_id, t.tranche_id, t.category_id, t.amount_minor
         FROM "transaction" t
        WHERE t.tranche_id IS NOT NULL
       UNION ALL
       SELECT sl.transaction_id, sl.tranche_id, sl.category_id, sl.amount_minor
         FROM split_line sl
        WHERE sl.tranche_id IS NOT NULL
     )
     SELECT t.id, n.tranche_id AS "accountId",
            to_char(t.booking_date, 'YYYY-MM-DD') AS "bookingDate",
            -sum(n.amount_minor)::bigint AS "amountMinor"
       FROM named n
       JOIN tranche tr ON tr.account_id = n.tranche_id
       JOIN category c ON c.id = n.category_id
       JOIN category_group g ON g.id = c.group_id AND g.type = 'expense'
       JOIN "transaction" t ON t.id = n.transaction_id
      WHERE tr.mortgage_id = $1
        AND t.booking_date BETWEEN $2 AND $3
      GROUP BY t.id, n.tranche_id
      ORDER BY t.booking_date DESC, t.created_at DESC, t.id DESC`,
    [mortgageId, range.from, range.to],
  );
  return result.rows;
}
