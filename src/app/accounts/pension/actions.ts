'use server';

import { revalidatePath } from 'next/cache';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { createHolder, deleteHolder, renameHolder, type Holder } from '@/server/services/pension';

/** Runs a write as an action and, once it succeeds, revalidates the Accounts and Pension pages. */
async function runAndRevalidate<T>(write: () => Promise<T>): Promise<ActionResult<T>> {
  const result = await runAction(write);
  if (result.ok) revalidatePath('/accounts', 'layout');
  return result;
}

export async function createHolderAction(
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Holder>> {
  return runAndRevalidate(async () =>
    createHolder(await getServiceContext(), { name: formText(formData, 'name') }),
  );
}

export async function renameHolderAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Holder>> {
  return runAndRevalidate(async () =>
    renameHolder(await getServiceContext(), id, { name: formText(formData, 'name') }),
  );
}

export async function deleteHolderAction(id: string): Promise<ActionResult> {
  return runAndRevalidate(async () => deleteHolder(await getServiceContext(), id));
}
