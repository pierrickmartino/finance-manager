/**
 * How an Import and the Dormant state (GLOSSARY) of its Account act on each other: newer
 * Transactions end it, and undoing the Import that ended it brings it back.
 */

import type { Queryable } from '@/server/db/client';
import { setDormant } from '../accounts';
import { dataEndOf, loadAccountCoverage } from '../completeness/coverage';
import type { MutationScope } from '../context';
import type { Import } from './model';

interface DormantAccount {
  id: string;
  isDormant: boolean;
}

/**
 * Whether adding these entries ends the Account's Dormant state: one is booked after the last day
 * its Imports cover. Any does while they cover none.
 */
export async function endsDormantState(
  db: Queryable,
  account: DormantAccount,
  added: readonly { bookingDate: string }[],
): Promise<boolean> {
  if (!account.isDormant || added.length === 0) return false;
  const dataEnd = dataEndOf(await loadAccountCoverage(db, account.id));
  return dataEnd === null || added.some(({ bookingDate }) => bookingDate > dataEnd);
}

/**
 * Whether the latest change of the Account's Dormant state is this Import's. Read from History,
 * the only place that says who made it, so that a change by hand since then stands.
 */
async function isLastChangeBy(db: Queryable, accountId: string, importId: string) {
  const result = await db.query<{ isByImport: boolean }>(
    `SELECT actor_type = 'import' AND actor_id = $2 AS "isByImport"
     FROM history_entry
     WHERE entity_type = 'account' AND entity_id = $1 AND field = 'isDormant'
     ORDER BY seq DESC LIMIT 1`,
    [accountId, importId],
  );
  return result.rows[0]?.isByImport ?? false;
}

/**
 * Whether an Import made after the undone one still holds a Transaction newer than the data the
 * Account had before it: that one would have ended the Dormant state too.
 */
async function hasNewerSince(db: Queryable, undone: Import): Promise<boolean> {
  const coverage = await loadAccountCoverage(db, undone.accountId);
  const dataEnd = dataEndOf(coverage.filter(({ importedAt }) => importedAt < undone.importedAt));
  const result = await db.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM "transaction" t JOIN import i ON i.id = t.import_id
       WHERE i.account_id = $1 AND i.undone_at IS NULL AND i.imported_at > $2
         AND ($3::date IS NULL OR t.booking_date > $3)
     ) AS "exists"`,
    [undone.accountId, undone.importedAt, dataEnd],
  );
  return result.rows[0]!.exists;
}

/** Makes the Account Dormant again once the Import that ended it is undone, in the same Batch. */
export async function restoreDormant(
  scope: Pick<MutationScope, 'tx' | 'history'>,
  undone: Import,
): Promise<void> {
  if (!(await isLastChangeBy(scope.tx, undone.accountId, undone.id))) return;
  if (await hasNewerSince(scope.tx, undone)) return;
  await setDormant(scope, undone.accountId, true);
}
