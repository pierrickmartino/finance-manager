'use server';

import { revalidatePath } from 'next/cache';
import { accountHref } from '@/lib/accounts/links';
import { redirect } from 'next/navigation';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { ValidationError } from '@/server/services/errors';
import {
  commitImport,
  deleteImportedTransaction,
  discardImport,
  getImportPreview,
  previewImport,
  undoImport,
  type Reconciliation,
} from '@/server/services/imports';
import { readManualMatchDecisions } from './manual-match-decisions';
import { readNearDuplicateDecisions } from './near-duplicate-decisions';
import { readTransferDecisions } from './transfer-decisions';

/** Uploads a bank file into an Account and opens its preview. Nothing is saved yet. */
export async function previewImportAction(
  accountId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const result = await runAction(async () => {
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      throw new ValidationError('Choose a file to import');
    }
    return previewImport(await getServiceContext(), {
      accountId,
      fileName: file.name,
      content: new Uint8Array(await file.arrayBuffer()),
    });
  });
  if (!result.ok) return result;
  redirect(`/imports/${result.data.id}`);
}

/** What committing a preview with the choices made so far would do. */
export interface ImportOutcome {
  addedCount: number;
  linkedCount: number;
  reconciliation: Reconciliation;
  /** Whether it ends the Account's Dormant state (GLOSSARY). */
  endsDormant: boolean;
}

/** Works out the outcome of the choices in the commit form. Saves nothing. */
export async function importOutcomeAction(
  previewId: string,
  formData: FormData,
): Promise<ActionResult<ImportOutcome>> {
  return runAction(async () => {
    const preview = await getImportPreview(await getServiceContext(), previewId, {
      nearDuplicates: readNearDuplicateDecisions(formData),
      manualMatches: readManualMatchDecisions(formData),
    });
    return {
      addedCount: preview.added.length,
      linkedCount: preview.linked.length,
      reconciliation: preview.reconciliation,
      endsDormant: preview.endsDormant,
    };
  });
}

export async function commitImportAction(
  previewId: string,
  _previous: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const result = await runAction(async () =>
    commitImport(await getServiceContext(), {
      previewId,
      acceptOpeningBalance: formText(formData, 'acceptOpeningBalance') === 'on',
      nearDuplicateDecisions: readNearDuplicateDecisions(formData),
      manualMatchDecisions: readManualMatchDecisions(formData),
      transferDecisions: readTransferDecisions(formData),
    }),
  );
  if (!result.ok) return result;
  revalidatePath('/accounts', 'layout');
  redirect(accountHref(result.data.accountId, { tab: 'manage' }));
}

export async function discardImportAction(
  previewId: string,
  accountId: string,
  _previous: ActionResult | null,
): Promise<ActionResult> {
  const result = await runAction(async () => discardImport(await getServiceContext(), previewId));
  if (!result.ok) return result;
  redirect(accountHref(accountId, { tab: 'manage' }));
}

/**
 * Undoes a whole Import: the Transactions it added are deleted, those it linked become Manual
 * again, and it is marked undone.
 */
export async function undoImportAction(
  importId: string,
  _previous: ActionResult | null,
): Promise<ActionResult> {
  const result = await runAction(async () => {
    await undoImport(await getServiceContext(), importId);
  });
  if (result.ok) revalidatePath('/accounts', 'layout');
  return result;
}

/** Deletes one imported Transaction, for a bank error, keeping the rest of its Import. */
export async function deleteImportedTransactionAction(
  transactionId: string,
  _previous: ActionResult | null,
): Promise<ActionResult> {
  const result = await runAction(async () =>
    deleteImportedTransaction(await getServiceContext(), transactionId),
  );
  if (result.ok) revalidatePath('/accounts', 'layout');
  return result;
}
