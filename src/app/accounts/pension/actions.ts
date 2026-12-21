'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { PENSION_PATH } from '@/lib/pension/links';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import {
  createHolder,
  createPensionAsset,
  deleteHolder,
  deletePensionAsset,
  deletePensionAssetValue,
  recordPensionAssetValue,
  renameHolder,
  updatePensionAsset,
  updatePensionAssetValue,
  type Holder,
  type PensionAsset,
  type PensionAssetInput,
  type PensionAssetValue,
} from '@/server/services/pension';
import { typedDatedValue } from '@/server/typed-dated-value';
import { PENSION_VALUE_NOUN } from './view';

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

function typedPensionAsset(formData: FormData): PensionAssetInput {
  return {
    name: formText(formData, 'name'),
    holderId: formText(formData, 'holderId'),
    type: formText(formData, 'type'),
  };
}

export async function createPensionAssetAction(
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<PensionAsset>> {
  return runAndRevalidate(async () =>
    createPensionAsset(await getServiceContext(), typedPensionAsset(formData)),
  );
}

export async function updatePensionAssetAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<PensionAsset>> {
  return runAndRevalidate(async () =>
    updatePensionAsset(await getServiceContext(), id, typedPensionAsset(formData)),
  );
}

/** Deletes the Pension asset with its values, then opens the Pension page. */
export async function deletePensionAssetAction(id: string): Promise<ActionResult> {
  const result = await runAndRevalidate(async () =>
    deletePensionAsset(await getServiceContext(), id),
  );
  if (!result.ok) return result;
  redirect(PENSION_PATH);
}

export async function recordPensionAssetValueAction(
  pensionAssetId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<PensionAssetValue>> {
  return runAndRevalidate(async () =>
    recordPensionAssetValue(
      await getServiceContext(),
      pensionAssetId,
      await typedDatedValue(formData, PENSION_VALUE_NOUN),
    ),
  );
}

export async function updatePensionAssetValueAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<PensionAssetValue>> {
  return runAndRevalidate(async () =>
    updatePensionAssetValue(
      await getServiceContext(),
      id,
      await typedDatedValue(formData, PENSION_VALUE_NOUN),
    ),
  );
}

export async function deletePensionAssetValueAction(id: string): Promise<ActionResult> {
  return runAndRevalidate(async () => deletePensionAssetValue(await getServiceContext(), id));
}
