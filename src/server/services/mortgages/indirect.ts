import type { Queryable } from '@/server/db/client';

/** A Transaction that moved money into a Pledged 3a. */
export interface IndirectAmortisationRow {
  id: string;
  accountId: string;
  bookingDate: string;
  amountMinor: number;
}

/**
 * The Indirect amortisation of the Mortgage booked from `from` to `to`, newest first: every
 * Transaction that moves money into one of its Pledged 3a Accounts, a Transfer side or not.
 * Growth inside a 3a is no Transaction, so it never counts; nor does money taken out, nor a
 * Transfer whose other side is a Pledged 3a of the same Mortgage (money already set aside).
 */
export async function loadIndirectAmortisation(
  db: Queryable,
  mortgageId: string,
  range: { from: string; to: string },
): Promise<IndirectAmortisationRow[]> {
  const result = await db.query<IndirectAmortisationRow>(
    `SELECT t.id, t.account_id AS "accountId", to_char(t.booking_date, 'YYYY-MM-DD') AS "bookingDate",
            t.amount_minor AS "amountMinor"
       FROM "transaction" t
       JOIN pledge p ON p.account_id = t.account_id
      WHERE p.mortgage_id = $1
        AND t.amount_minor > 0
        AND t.booking_date BETWEEN $2 AND $3
        AND NOT EXISTS (
          SELECT 1 FROM "transaction" other
            JOIN pledge op ON op.account_id = other.account_id
           WHERE t.transfer_id IS NOT NULL
             AND other.transfer_id = t.transfer_id
             AND other.id <> t.id
             AND op.mortgage_id = $1
        )
      ORDER BY t.booking_date DESC, t.created_at DESC, t.id DESC`,
    [mortgageId, range.from, range.to],
  );
  return result.rows;
}
