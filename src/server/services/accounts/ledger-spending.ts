import type { ServiceContext } from '../context';
import type { DateSpan } from '../reporting/periods';

/** One line of an Account's spending: a whole Transaction, or a Split line of one. */
export interface LedgerSpendingLine {
  transactionId: string;
  date: string;
  /** Its Payee's name (a Split line's own, else its Transaction's), else the bank's description. */
  name: string;
  /** Its Expense Category; null while Unclassified. */
  categoryId: string | null;
  categoryName: string | null;
  /** That Category's group: a Category's name is its own only within it. */
  groupName: string | null;
  /** Signed, in minor units of the Account's Currency: a refund is above zero. */
  amountMinor: number;
}

/**
 * What an Account spent over a Ledger's Period, as Analytics counts it (GLOSSARY: Spending by
 * Category): every line under an Expense Category, refunds included, and the money out still
 * Unclassified. Transfers are no spending, and Split lines count by their own Category. In the
 * Account's own Currency, in Ledger order.
 */
export async function readLedgerSpending(
  ctx: ServiceContext,
  accountId: string,
  { from, to }: DateSpan,
): Promise<LedgerSpendingLine[]> {
  const result = await ctx.db.query<LedgerSpendingLine>(
    `WITH line AS (
       SELECT t.id, t.booking_date, t.entry_order, t.raw_description, 0 AS place,
              t.amount_minor, t.category_id, t.transfer_id, t.payee_id
       FROM "transaction" t
       WHERE t.account_id = $1 AND t.booking_date BETWEEN $2 AND $3
         AND NOT EXISTS (SELECT 1 FROM split_line sl WHERE sl.transaction_id = t.id)
       UNION ALL
       SELECT t.id, t.booking_date, t.entry_order, t.raw_description,
              sl.position,
              sl.amount_minor, sl.category_id, sl.transfer_id, coalesce(sl.payee_id, t.payee_id)
       FROM split_line sl
       JOIN "transaction" t ON t.id = sl.transaction_id
       WHERE t.account_id = $1 AND t.booking_date BETWEEN $2 AND $3)
     SELECT line.id AS "transactionId", line.booking_date AS date,
            coalesce(p.name, line.raw_description) AS name,
            c.id AS "categoryId", c.name AS "categoryName", g.name AS "groupName",
            line.amount_minor AS "amountMinor"
     FROM line
     LEFT JOIN payee p ON p.id = line.payee_id
     LEFT JOIN category c ON c.id = line.category_id
     LEFT JOIN category_group g ON g.id = c.group_id
     WHERE line.transfer_id IS NULL
       AND (g.type = 'expense' OR (c.id IS NULL AND line.amount_minor < 0))
     ORDER BY line.booking_date, line.entry_order, line.place`,
    [accountId, from, to],
  );
  return result.rows;
}
