'use server';

import { revalidatePath } from 'next/cache';
import { runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import {
  bulkEditClassification,
  type BulkChanges,
  type BulkEditResult,
} from '@/server/services/transactions/bulk-edit';
import {
  undoBulkEdit,
  type BulkEditUndoResult,
} from '@/server/services/transactions/bulk-edit-undo';
import { scopeInput, type BulkScope } from './scope';

function revalidateLists(): void {
  revalidatePath('/transactions');
  revalidatePath('/unclassified');
}

/**
 * The one Bulk edit action, shared by the Transactions list and the Unclassified page: applies
 * `changes` to the Transactions in `scope` and revalidates both pages. `expectedCount`, given for
 * a whole group or filter, is the count the user confirmed: the edit is refused if the scope
 * holds another number by now.
 */
export async function bulkEditAction(
  scope: BulkScope,
  changes: BulkChanges,
  expectedCount?: number,
): Promise<ActionResult<BulkEditResult>> {
  const result = await runAction(async () =>
    bulkEditClassification(await getServiceContext(), {
      ...scopeInput(scope),
      expectedCount,
      changes,
    }),
  );
  if (result.ok) revalidateLists();
  return result;
}

/** Undoes the Bulk edit of History Batch `batchId` and revalidates both pages. */
export async function undoBulkEditAction(
  batchId: string,
): Promise<ActionResult<BulkEditUndoResult>> {
  const result = await runAction(async () => undoBulkEdit(await getServiceContext(), batchId));
  if (result.ok) revalidateLists();
  return result;
}
