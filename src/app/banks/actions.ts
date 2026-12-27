'use server';

import { revalidatePath } from 'next/cache';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { createBank, updateBank, type Bank } from '@/server/services/banks';

export async function createBankAction(
  _previous: ActionResult<Bank> | null,
  formData: FormData,
): Promise<ActionResult<Bank>> {
  const result = await runAction(async () =>
    createBank(await getServiceContext(), {
      name: formText(formData, 'name'),
      website: formText(formData, 'website'),
    }),
  );
  if (result.ok) revalidatePath('/banks');
  return result;
}

/** Saves a Bank's name and website, which its logo on the Banks page and Analytics comes from. */
export async function updateBankAction(
  bankId: string,
  _previous: ActionResult<Bank> | null,
  formData: FormData,
): Promise<ActionResult<Bank>> {
  const result = await runAction(async () =>
    updateBank(await getServiceContext(), bankId, {
      name: formText(formData, 'name'),
      website: formText(formData, 'website'),
    }),
  );
  if (result.ok) {
    revalidatePath('/banks');
    revalidatePath('/analytics');
  }
  return result;
}
