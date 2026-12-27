'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { parseRate } from '@/lib/format/parse-rate';
import { TAX_FX_RATE_NAMES, type TaxFxRateKind } from '@/lib/tax/fx-rates';
import { TAX_PATH, taxHref } from '@/lib/tax/links';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { getRequestDisplaySettings } from '@/server/formatter';
import {
  createTaxGroup,
  deleteTaxGroup,
  markCategory,
  renameTaxGroup,
  setTaxFxRates,
  type TaxGroup,
} from '@/server/services/tax';
import { ValidationError } from '@/server/services/errors';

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

/** Deletes a Tax group, then opens the Tax file of the same Tax year, its Edit drawer closed. */
export async function deleteTaxGroupAction(id: string, year: number): Promise<ActionResult<void>> {
  const result = await runAndRevalidate(async () => deleteTaxGroup(await getServiceContext(), id));
  if (!result.ok) return result;
  redirect(taxHref(year));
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

/**
 * A Tax FX rate as typed, in the user's number format: an emptied field removes the rate (null), and
 * one the form does not show leaves it as it is.
 */
async function typedRate(
  formData: FormData,
  kind: TaxFxRateKind,
): Promise<string | null | undefined> {
  if (!formData.has(kind)) return undefined;
  const text = formText(formData, kind).trim();
  if (text === '') return null;
  const { numberFormat } = await getRequestDisplaySettings();
  const rate = parseRate(text, numberFormat);
  if (rate === null) {
    const message = `The ${TAX_FX_RATE_NAMES[kind]} "${text}" is not a number greater than zero`;
    throw new ValidationError(message, { [kind]: message });
  }
  return rate;
}

/** Enters, corrects or removes the Tax FX rates of one Currency for a Tax year. */
export async function setTaxFxRatesAction(
  year: number,
  currency: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<void>> {
  return runAndRevalidate(async () =>
    setTaxFxRates(await getServiceContext(), {
      year,
      currency,
      average: await typedRate(formData, 'average'),
      yearEnd: await typedRate(formData, 'yearEnd'),
    }),
  );
}
