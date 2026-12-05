import { z } from 'zod';
import type { Queryable } from '@/server/db/client';
import { transactionCountLabel } from '@/lib/text';
import { mutate, type MutationScope, type ServiceContext } from '../context';
import { parseInput, ValidationError } from '../errors';
import { recordChangedClassifications } from './classification';

/**
 * Undo of a Bulk edit (spec 62): puts back the Payee, Category, locks and Tags each Transaction
 * had just before the edit, as one new History Batch. History keeps readable names, not ids, so
 * the edit saves what it replaces in `bulk_edit_undo` (`saveBulkEditUndo`) inside its own
 * transaction. An edit can be undone once, within UNDO_WINDOW_HOURS, and only while nothing
 * has changed any of its Transactions since: otherwise undoing would silently overwrite a
 * later edit, so it is refused and the Transactions are left as they are.
 */

/** How long after a Bulk edit it can still be undone; older undo data is pruned. */
export const UNDO_WINDOW_HOURS = 24;

const GONE = 'This Bulk edit can no longer be undone';
const CHANGED_SINCE =
  'Some of these Transactions have changed since this Bulk edit, so it can no longer be undone';
const DELETED_SINCE =
  'A Payee, Category or Tag this Bulk edit replaced has since been deleted, so it can no longer be undone';

/** Postgres' foreign key violation. */
const FOREIGN_KEY_VIOLATION = '23503';

const batchIdInput = z.uuid({ error: GONE });

export interface BulkEditUndoResult {
  /** The undo's own History Batch. */
  batchId: string;
  /** Transactions whose Payee, Category or Tags it put back (a change of locks alone doesn't count). */
  count: number;
}

/**
 * Saves the classification of `ids` as it is now, so the Bulk edit `batchId` about to change
 * them can be undone. Call it after locking the Transactions and before writing. Prunes undo
 * data older than UNDO_WINDOW_HOURS.
 */
export async function saveBulkEditUndo(
  tx: Queryable,
  batchId: string,
  ids: readonly string[],
): Promise<void> {
  await tx.query(
    `DELETE FROM bulk_edit_undo WHERE created_at < now() - make_interval(hours => $1)`,
    [UNDO_WINDOW_HOURS],
  );
  await tx.query(
    `INSERT INTO bulk_edit_undo
       (batch_id, transaction_id, payee_id, category_id, locked_fields, tags)
     SELECT $1, t.id, t.payee_id, t.category_id, t.locked_fields,
            coalesce((SELECT jsonb_agg(jsonb_build_object('tagId', tt.tag_id, 'source', tt.source))
                      FROM transaction_tag tt WHERE tt.transaction_id = t.id), '[]'::jsonb)
     FROM "transaction" t
     WHERE t.id = ANY($2::uuid[])`,
    [batchId, ids],
  );
}

/** The Transactions the edit saved undo data for (still existing), locked for the undo. */
async function lockUndoTransactions(tx: Queryable, batchId: string): Promise<string[]> {
  const rows = await tx.query<{ id: string }>(
    `SELECT t.id FROM bulk_edit_undo u JOIN "transaction" t ON t.id = u.transaction_id
     WHERE u.batch_id = $1 AND u.created_at >= now() - make_interval(hours => $2)
     ORDER BY t.id
     FOR UPDATE OF t, u`,
    [batchId, UNDO_WINDOW_HOURS],
  );
  return rows.rows.map((row) => row.id);
}

/**
 * Refuses the undo when any of the Transactions has a History entry after the edit's own (a
 * later manual edit, a Rule, a split...), or when the edit recorded no change at all.
 */
async function refuseChangedSince(
  tx: Queryable,
  batchId: string,
  ids: readonly string[],
): Promise<void> {
  const result = await tx.query<{ lastSeq: string | null; changedSince: boolean }>(
    `WITH edit AS (SELECT max(seq) AS last_seq FROM history_entry WHERE batch_id = $1)
     SELECT edit.last_seq AS "lastSeq",
            EXISTS (SELECT 1 FROM history_entry e
                    WHERE e.entity_type = 'transaction' AND e.entity_id = ANY($2::text[])
                      AND e.seq > edit.last_seq) AS "changedSince"
     FROM edit`,
    [batchId, ids],
  );
  const row = result.rows[0];
  if (!row || row.lastSeq === null) throw new ValidationError(GONE);
  if (row.changedSince) throw new ValidationError(CHANGED_SINCE);
}

/** Writes the saved Payee, Category, locks and Tags back, in a few set-based statements. */
async function restore(tx: Queryable, batchId: string, ids: readonly string[]): Promise<void> {
  try {
    await tx.query(
      `UPDATE "transaction" t
       SET payee_id = u.payee_id, category_id = u.category_id, locked_fields = u.locked_fields
       FROM bulk_edit_undo u
       WHERE u.batch_id = $1 AND u.transaction_id = t.id`,
      [batchId],
    );
    await tx.query('DELETE FROM transaction_tag WHERE transaction_id = ANY($1::uuid[])', [ids]);
    await tx.query(
      `INSERT INTO transaction_tag (transaction_id, tag_id, source)
       SELECT u.transaction_id, (tag ->> 'tagId')::uuid, tag ->> 'source'
       FROM bulk_edit_undo u CROSS JOIN jsonb_array_elements(u.tags) AS tag
       WHERE u.batch_id = $1 AND u.transaction_id = ANY($2::uuid[])`,
      [batchId, ids],
    );
  } catch (error: unknown) {
    if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) {
      throw new ValidationError(DELETED_SINCE);
    }
    throw error;
  }
}

/**
 * Undoes the Bulk edit whose History Batch is `batchId`: every Transaction it selected gets
 * back the Payee, Category, locks and Tags it had before, all or nothing. The Payees and Tags
 * the edit created stay, unused. Refused once undone, after UNDO_WINDOW_HOURS, or when any of
 * its Transactions has changed since.
 */
export async function undoBulkEdit(
  ctx: ServiceContext,
  batchId: string,
): Promise<BulkEditUndoResult> {
  const id = parseInput(batchIdInput, batchId);
  return mutate(ctx, async (scope: MutationScope) => {
    const ids = await lockUndoTransactions(scope.tx, id);
    if (ids.length === 0) throw new ValidationError(GONE);
    await refuseChangedSince(scope.tx, id, ids);
    const { changedIds } = await recordChangedClassifications(scope, ids, () =>
      restore(scope.tx, id, ids),
    );
    await scope.tx.query('DELETE FROM bulk_edit_undo WHERE batch_id = $1', [id]);
    await scope.history.summarize(
      `Undid a Bulk edit: ${transactionCountLabel(changedIds.length)} put back`,
    );
    return { batchId: scope.history.batchId, count: changedIds.length };
  });
}
