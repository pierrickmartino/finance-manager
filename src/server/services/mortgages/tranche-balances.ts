import type { Queryable } from '@/server/db/client';

/**
 * A Tranche's balance (ADR-0043, GLOSSARY: Tranche): its amount borrowed, owed from its start
 * date, less the Principal repayments naming it. A Principal repayment is money into the
 * Tranche's loan Account, on a Transaction or a Split line, that names the Tranche; in an Account
 * whose only open Tranche it is, a line naming none counts for it too. A Tranche replaced by a
 * Refinancing in the same Account hands its balance over on the new one's start date and closes
 * at zero then.
 */

/** What a Tranche's balance is computed from, besides its repayments. */
export interface TrancheBasis {
  id: string;
  accountId: string;
  startDate: string;
  /** Positive, in minor units of the Account's Currency. */
  amountBorrowedMinor: number;
  /** The start date of the Tranche replacing it in the same Account; null when none does. */
  replacedOn: string | null;
}

/** One Transaction's repayment of one Tranche: money into its loan Account, positive. */
export interface RepaymentRow {
  /** The Transaction. */
  id: string;
  trancheId: string;
  bookingDate: string;
  amountMinor: number;
  /**
   * The other side of its Transfer is on a loan Account holding a Tranche of the same Mortgage:
   * a Refinancing at another Account, which moves the debt rather than reducing it.
   */
  isRefinancing: boolean;
}

/** SQL: the start date of the Tranche replacing the Tranche aliased `tr`, or NULL. */
export const REPLACED_ON = `(SELECT r.start_date FROM tranche r WHERE r.replaces_tranche_id = tr.id)`;

/** SQL: the columns of a TrancheBasis for a Tranche aliased `tr`. */
const TRANCHE_BASIS_COLUMNS = `tr.id, tr.account_id AS "accountId", tr.start_date AS "startDate",
  tr.amount_borrowed_minor AS "amountBorrowedMinor", ${REPLACED_ON} AS "replacedOn"`;

/**
 * SQL: every line of the Accounts holding a Tranche, a whole Transaction or one Split line, with
 * the Tranche it names and the Transfer it is a side of.
 */
const LOAN_LINES = `loan_line AS (
    SELECT t.id, t.account_id, t.booking_date, t.created_at, t.amount_minor, t.tranche_id,
           t.transfer_id
      FROM "transaction" t
     WHERE t.account_id IN (SELECT account_id FROM tranche)
       AND NOT EXISTS (SELECT 1 FROM split_line s WHERE s.transaction_id = t.id)
    UNION ALL
    SELECT t.id, t.account_id, t.booking_date, t.created_at, sl.amount_minor, sl.tranche_id,
           sl.transfer_id
      FROM split_line sl JOIN "transaction" t ON t.id = sl.transaction_id
     WHERE t.account_id IN (SELECT account_id FROM tranche)
  )`;

/** SQL: whether Tranche `o` is open on line `l`'s booking date: started, and not replaced yet. */
const OPEN_ON_LINE = (o: string) => `${o}.start_date <= l.booking_date
  AND NOT EXISTS (SELECT 1 FROM tranche rep
                   WHERE rep.replaces_tranche_id = ${o}.id AND rep.start_date <= l.booking_date)`;

/**
 * The repayments of the Tranches `trancheIds` booked from `from` (null: any time) to `to`, newest
 * first, one row per Transaction, Tranche and kind. A line counts from its Tranche's start date.
 */
export async function loadRepayments(
  db: Queryable,
  trancheIds: readonly string[],
  range: { from: string | null; to: string },
): Promise<RepaymentRow[]> {
  if (trancheIds.length === 0) return [];
  const result = await db.query<RepaymentRow>(
    `WITH ${LOAN_LINES},
     repayment AS (
       SELECT l.id, tr.id AS tranche_id, l.booking_date, l.created_at, l.amount_minor,
              (l.transfer_id IS NOT NULL AND EXISTS (
                 SELECT 1 FROM loan_line o JOIN tranche otr ON otr.account_id = o.account_id
                  WHERE o.transfer_id = l.transfer_id AND o.account_id <> l.account_id
                    AND otr.mortgage_id = tr.mortgage_id)) AS is_refinancing
         FROM loan_line l
         JOIN tranche tr ON tr.account_id = l.account_id
        WHERE tr.id = ANY($1::uuid[])
          AND l.amount_minor > 0
          AND l.booking_date >= tr.start_date
          AND ($2::date IS NULL OR l.booking_date >= $2::date)
          AND l.booking_date <= $3::date
          AND (l.tranche_id = tr.id
               OR (l.tranche_id IS NULL AND ${OPEN_ON_LINE('tr')}
                   AND NOT EXISTS (SELECT 1 FROM tranche o
                                    WHERE o.account_id = tr.account_id AND o.id <> tr.id
                                      AND ${OPEN_ON_LINE('o')})))
     )
     SELECT id, tranche_id AS "trancheId", to_char(booking_date, 'YYYY-MM-DD') AS "bookingDate",
            sum(amount_minor)::bigint AS "amountMinor", is_refinancing AS "isRefinancing"
       FROM repayment
      GROUP BY id, tranche_id, booking_date, created_at, is_refinancing
      ORDER BY booking_date DESC, created_at DESC, id DESC`,
    [trancheIds, range.from, range.to],
  );
  return result.rows;
}

/** The repayments summed into a Tranche's balance at the end of `date`. */
function repaidBy(
  repayments: readonly RepaymentRow[],
  trancheId: string,
  date: string,
  after: string | null,
): number {
  return repayments
    .filter(
      (row) =>
        row.trancheId === trancheId &&
        row.bookingDate <= date &&
        (after === null || row.bookingDate > after),
    )
    .reduce((sum, row) => sum + row.amountMinor, 0);
}

/**
 * The Tranche's balance at the end of `date`, negative while owed: nothing before its start date;
 * then its amount borrowed less the repayments naming it; once replaced, zero plus anything still
 * paid in naming it after that. `repayments` must hold its repayments to `date` at least.
 */
export function trancheBalanceOn(
  tranche: TrancheBasis,
  repayments: readonly RepaymentRow[],
  date: string,
): number {
  if (date < tranche.startDate) return 0;
  if (tranche.replacedOn !== null && date >= tranche.replacedOn) {
    return repaidBy(repayments, tranche.id, date, tranche.replacedOn);
  }
  return -tranche.amountBorrowedMinor + repaidBy(repayments, tranche.id, date, null);
}

/** The balance a replacing Tranche takes over from `replaced` on `date`: what it still owes. */
export function balanceTakenOver(
  replaced: TrancheBasis,
  repayments: readonly RepaymentRow[],
  date: string,
): number {
  return trancheBalanceOn({ ...replaced, replacedOn: null }, repayments, date);
}

/** Each Tranche's balance at the end of `date`, in `tranches`' order. */
export async function trancheBalancesOn(
  db: Queryable,
  tranches: readonly TrancheBasis[],
  date: string,
): Promise<number[]> {
  const repayments = await loadRepayments(
    db,
    tranches.map((tranche) => tranche.id),
    { from: null, to: date },
  );
  return tranches.map((tranche) => trancheBalanceOn(tranche, repayments, date));
}

/** The basis of each Tranche among `ids`, keyed by id. */
export async function loadTrancheBases(
  db: Queryable,
  ids: readonly string[],
): Promise<Map<string, TrancheBasis>> {
  if (ids.length === 0) return new Map();
  const result = await db.query<TrancheBasis>(
    `SELECT ${TRANCHE_BASIS_COLUMNS} FROM tranche tr WHERE tr.id = ANY($1::uuid[])`,
    [ids],
  );
  return new Map(result.rows.map((row) => [row.id, row]));
}
