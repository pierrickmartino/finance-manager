'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { parseAmount } from '@/lib/format/parse-amount';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { getRequestDisplaySettings } from '@/server/formatter';
import { ValidationError } from '@/server/services/errors';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import {
  createRealEstate,
  deleteRealEstate,
  deleteValuation,
  recordValuation,
  renameRealEstate,
  updateValuation,
  type RealEstate,
  type Valuation,
  type ValuationInput,
} from '@/server/services/real-estate';
import { REAL_ESTATE_SECTION_HREF } from '@/lib/real-estate/links';
import { MORTGAGES_PATH } from '../view';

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

/** The Valuation typed in a form: its date and its amount in CHF, in the user's number format. */
async function typedValuation(formData: FormData): Promise<ValuationInput> {
  const { numberFormat } = await getRequestDisplaySettings();
  const text = formText(formData, 'amount').trim();
  if (text === '') {
    throw new ValidationError('Valuation is required', { amountMinor: 'Valuation is required' });
  }
  const amountMinor = parseAmount(text, numberFormat, BASE_CURRENCY);
  if (amountMinor === null) {
    const message = `Valuation "${text}" is not a number`;
    throw new ValidationError(message, { amountMinor: message });
  }
  return { date: formText(formData, 'date'), amountMinor };
}

export async function recordValuationAction(
  realEstateId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Valuation>> {
  return runAndRevalidate(async () =>
    recordValuation(await getServiceContext(), realEstateId, await typedValuation(formData)),
  );
}

export async function updateValuationAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Valuation>> {
  return runAndRevalidate(async () =>
    updateValuation(await getServiceContext(), id, await typedValuation(formData)),
  );
}

export async function deleteValuationAction(id: string): Promise<ActionResult> {
  return runAndRevalidate(async () => deleteValuation(await getServiceContext(), id));
}
