import { z } from 'zod';
import type { ServiceContext } from '../context';
import { parseInput } from '../errors';

/** What a Transaction's look-alikes were classified as, to offer on it (F13). */
export interface ClassificationSuggestion {
  /** The Payee most often given to them; null when none has one. */
  payeeName: string | null;
  /** The Category most often given to them; null when none has one. */
  category: { id: string; name: string } | null;
}

/**
 * Other Transactions that look like `$1`: the same normalised description, or the same
 * counterparty name, which stays put where a card's description carries its date.
 */
const LOOK_ALIKES = `
  WITH me AS (SELECT id, description_key, counterparty_name FROM "transaction" WHERE id = $1)
  SELECT t.payee_id, t.category_id, t.booking_date
  FROM "transaction" t, me
  WHERE t.id <> me.id
    AND (t.description_key = me.description_key
         OR (me.counterparty_name IS NOT NULL AND t.counterparty_name = me.counterparty_name))`;

/** The most frequent of a look-alike column, the latest used first on a tie. */
const mostFrequent = (column: string, table: string): string => `
  SELECT x.id, x.name FROM (${LOOK_ALIKES}) s JOIN ${table} x ON x.id = s.${column}
  GROUP BY x.id, x.name ORDER BY count(*) DESC, max(s.booking_date) DESC LIMIT 1`;

/**
 * The Payee and Category the Transaction's look-alikes were most often given (a split
 * Transaction has no Category of its own, so it adds none). Nothing for one without them.
 */
export async function suggestClassification(
  ctx: ServiceContext,
  transactionId: string,
): Promise<ClassificationSuggestion> {
  const id = parseInput(z.uuid(), transactionId);
  const [payee, category] = await Promise.all([
    ctx.db.query<{ id: string; name: string }>(mostFrequent('payee_id', 'payee'), [id]),
    ctx.db.query<{ id: string; name: string }>(mostFrequent('category_id', 'category'), [id]),
  ]);
  const found = category.rows[0];
  return {
    payeeName: payee.rows[0]?.name ?? null,
    category: found ? { id: found.id, name: found.name } : null,
  };
}
