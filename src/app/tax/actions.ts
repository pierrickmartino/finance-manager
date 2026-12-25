'use server';

import { revalidatePath } from 'next/cache';
import { TAX_PATH } from '@/lib/tax/links';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import {
  createTaxGroup,
  deleteTaxGroup,
  markCategory,
  renameTaxGroup,
  type TaxGroup,
} from '@/server/services/tax';

/** Runs a write as an action and, once it succeeds, revalidates the Tax file. */
async function runAndRevalidate<T>(write: () => Promise<T>): Promise<ActionResult<T>> {
  const result = await runAction(write);
  if (result.ok) revalidatePath(TAX_PATH, 'layout');
  return result;
}

export async function createTaxGroupAction(
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<TaxGroup>> {
  return runAndRevalidate(async () =>
    createTaxGroup(await getServiceContext(), { name: formText(formData, 'name') }),
  );
}

export async function renameTaxGroupAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<TaxGroup>> {
  return runAndRevalidate(async () =>
    renameTaxGroup(await getServiceContext(), id, { name: formText(formData, 'name') }),
  );
}

export async function deleteTaxGroupAction(id: string): Promise<ActionResult<void>> {
  return runAndRevalidate(async () => deleteTaxGroup(await getServiceContext(), id));
}

/** Marks a Category with a Tax group, or removes its mark (null). */
export async function markCategoryAction(
  categoryId: string,
  taxGroupId: string | null,
): Promise<ActionResult<void>> {
  return runAndRevalidate(async () =>
    markCategory(await getServiceContext(), categoryId, { taxGroupId }),
  );
}
