'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import {
  createRealEstate,
  deleteRealEstate,
  deleteValuation,
  recordValuation,
  renameRealEstate,
  updateValuation,
  type RealEstate,
  type Valuation,
} from '@/server/services/real-estate';
import { REAL_ESTATE_SECTION_HREF } from '@/lib/real-estate/links';
import { typedDatedValue } from '@/server/typed-dated-value';
import { MORTGAGES_PATH } from '../view';
import { VALUATION_NOUN } from './view';

/** Runs a write as an action and, once it succeeds, revalidates the Mortgages pages. */
async function runAndRevalidate<T>(write: () => Promise<T>): Promise<ActionResult<T>> {
  const result = await runAction(write);
  if (result.ok) revalidatePath(MORTGAGES_PATH, 'layout');
  return result;
}

export async function createRealEstateAction(
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<RealEstate>> {
  return runAndRevalidate(async () =>
    createRealEstate(await getServiceContext(), { name: formText(formData, 'name') }),
  );
}

export async function renameRealEstateAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<RealEstate>> {
  return runAndRevalidate(async () =>
    renameRealEstate(await getServiceContext(), id, { name: formText(formData, 'name') }),
  );
}

/** Deletes the Real Estate with its Valuations, then opens the Mortgages page. */
export async function deleteRealEstateAction(id: string): Promise<ActionResult> {
  const result = await runAndRevalidate(async () =>
    deleteRealEstate(await getServiceContext(), id),
  );
  if (!result.ok) return result;
  redirect(REAL_ESTATE_SECTION_HREF);
}

export async function recordValuationAction(
  realEstateId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Valuation>> {
  return runAndRevalidate(async () =>
    recordValuation(
      await getServiceContext(),
      realEstateId,
      await typedDatedValue(formData, VALUATION_NOUN),
    ),
  );
}

export async function updateValuationAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Valuation>> {
  return runAndRevalidate(async () =>
    updateValuation(await getServiceContext(), id, await typedDatedValue(formData, VALUATION_NOUN)),
  );
}

export async function deleteValuationAction(id: string): Promise<ActionResult> {
  return runAndRevalidate(async () => deleteValuation(await getServiceContext(), id));
}
