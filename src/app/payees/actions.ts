'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import {
  createPayee,
  deletePayee,
  mergePayees,
  updatePayee,
  type Payee,
} from '@/server/services/payees';
import { payeesHrefAfterForm } from './form-location';

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  const result = await runAction(fn);
  if (result.ok) {
    revalidatePath('/payees');
    revalidatePath('/transactions', 'layout');
    revalidatePath('/recurring-payments');
  }
  return result;
}

/** Creates a Payee; the Add drawer then opens it, keeping the map's filter. */
export async function createPayeeAction(
  _previous: ActionResult<Payee> | null,
  formData: FormData,
): Promise<ActionResult<Payee>> {
  return run(async () => createPayee(await getServiceContext(), formText(formData, 'name')));
}

/** Saves a Payee's name and website, which its logo on Payees and Recurring payments comes from. */
export async function updatePayeeAction(
  id: string,
  _previous: ActionResult<Payee> | null,
  formData: FormData,
): Promise<ActionResult<Payee>> {
  return run(async () =>
    updatePayee(await getServiceContext(), id, {
      name: formText(formData, 'name'),
      website: formText(formData, 'website'),
    }),
  );
}

/**
 * Merges a Payee into another and opens that one (the merged Payee no longer exists), keeping
 * the map's filter.
 */
export async function mergePayeeAction(
  id: string,
  _previous: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  const targetId = formText(formData, 'targetId');
  const result = await run(async () => mergePayees(await getServiceContext(), id, targetId));
  if (!result.ok) return result;
  redirect(payeesHrefAfterForm(formData, targetId));
}

/** Deletes a Payee, then shows the map without it, keeping its filter and Period. */
export async function deletePayeeAction(
  id: string,
  _previous: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  const result = await run(async () => deletePayee(await getServiceContext(), id));
  if (!result.ok) return result;
  redirect(payeesHrefAfterForm(formData, undefined));
}
