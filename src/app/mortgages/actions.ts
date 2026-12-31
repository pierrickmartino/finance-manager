'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { NumberFormat } from '@/lib/format';
import { parseAmount } from '@/lib/format/parse-amount';
import { parseBasisPoints } from '@/lib/mortgages/basis-points';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { getRequestDisplaySettings } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import { ValidationError } from '@/server/services/errors';
import {
  addTranche,
  deleteMortgage,
  deleteTranche,
  createMortgage,
  pledgeAccount,
  unpledgeAccount,
  updateMortgage,
  updateTrancheTerms,
  type Mortgage,
  type Pledge,
  type RateType,
  type TrancheTerms,
  type TrancheTermsInput,
} from '@/server/services/mortgages';
import { MORTGAGES_PATH, mortgagePath, mortgagePeriodHref } from './view';

/** A path to revalidate once a write succeeds, as `revalidatePath` takes it. */
type Revalidation = [path: string, type?: 'layout' | 'page'];

/** Runs a write as an action and, once it succeeds, revalidates the pages it changes. */
async function runAndRevalidate<T>(
  write: () => Promise<T>,
  ...paths: Revalidation[]
): Promise<ActionResult<T>> {
  const result = await runAction(write);
  if (result.ok) {
    for (const [path, type] of paths) revalidatePath(path, type);
  }
  return result;
}

export async function createMortgageAction(
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Mortgage>> {
  return runAndRevalidate(
    async () =>
      createMortgage(await getServiceContext(), {
        name: formText(formData, 'name'),
        realEstateId: formText(formData, 'realEstateId'),
      }),
    [MORTGAGES_PATH, 'layout'],
  );
}

/** Saves a Mortgage's name and Real Estate; its page and the Real Estate pages show them. */
export async function updateMortgageAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Mortgage>> {
  return runAndRevalidate(
    async () =>
      updateMortgage(await getServiceContext(), id, {
        name: formText(formData, 'name'),
        // Blank only for a Mortgage naming none yet, which then stays so.
        realEstateId: formText(formData, 'realEstateId') || undefined,
      }),
    [MORTGAGES_PATH, 'layout'],
  );
}

/**
 * Deletes a Mortgage, refused while it has a Tranche or a pledged 3a Account, then opens the
 * Mortgages page without it.
 */
export async function deleteMortgageAction(
  id: string,
  _previous: unknown,
  _formData: FormData,
): Promise<ActionResult<void>> {
  const result = await runAndRevalidate(
    async () => deleteMortgage(await getServiceContext(), id),
    [MORTGAGES_PATH, 'layout'],
  );
  if (!result.ok) return result;
  redirect(MORTGAGES_PATH);
}

/** Throws a field error saying the typed text is not a number. */
function notANumber(text: string, field: string, label: string): never {
  const message = `${label} "${text.trim()}" is not a number`;
  throw new ValidationError(message, { [field]: message });
}

/** A rate typed as a percentage in the user's number format, in basis points. */
function typedRate(formData: FormData, numberFormat: NumberFormat): number {
  const text = formText(formData, 'rate');
  return parseBasisPoints(text, numberFormat) ?? notANumber(text, 'rateBasisPoints', 'Rate');
}

/**
 * An amount borrowed typed in the Account's Currency, positive (the service refuses any other);
 * null when left blank.
 */
function typedAmountBorrowed(
  formData: FormData,
  numberFormat: NumberFormat,
  currency: string,
): number | null {
  const text = formText(formData, 'amountBorrowed').trim();
  if (text === '') return null;
  return (
    parseAmount(text, numberFormat, currency) ??
    notANumber(text, 'amountBorrowedMinor', 'Amount borrowed')
  );
}

/** The terms typed in a Tranche form: rate type, rate, start and Maturity dates. */
function typedTerms(
  formData: FormData,
  numberFormat: NumberFormat,
): Omit<TrancheTermsInput, 'amountBorrowedMinor'> {
  return {
    // Validated by the service; the cast only satisfies the compile-time input type.
    rateType: formText(formData, 'rateType') as RateType,
    rateBasisPoints: typedRate(formData, numberFormat),
    startDate: formText(formData, 'startDate'),
    maturityDate: formText(formData, 'maturityDate'),
  };
}

/**
 * Adds a Tranche held in the chosen loan Account to the Mortgage (ADR-0043). The rate is typed as
 * a percentage and the amount borrowed in the Account's Currency, both in the user's number
 * format. A blank amount borrowed takes over the balance of the Tranche it replaces, if any.
 */
export async function addTrancheAction(
  mortgageId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<TrancheTerms>> {
  return runAndRevalidate(
    async () => {
      const ctx = await getServiceContext();
      const { numberFormat } = await getRequestDisplaySettings();
      const accountId = formText(formData, 'accountId');
      if (accountId === '') {
        throw new ValidationError('Account is required', { accountId: 'Account is required' });
      }
      const { currency } = await getAccount(ctx, accountId);
      return addTranche(ctx, mortgageId, {
        accountId,
        ...typedTerms(formData, numberFormat),
        amountBorrowedMinor: typedAmountBorrowed(formData, numberFormat, currency),
        replacesTrancheId: formText(formData, 'replacesTrancheId'),
      });
    },
    [mortgagePath(mortgageId)],
    ['/accounts', 'layout'],
  );
}

/**
 * Edits a Tranche's terms; the rate is typed as a percentage and the amount borrowed in the
 * Tranche's Currency, in the user's number format.
 */
export async function updateTrancheTermsAction(
  mortgageId: string,
  trancheId: string,
  currency: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<TrancheTerms>> {
  return runAndRevalidate(async () => {
    const ctx = await getServiceContext();
    const { numberFormat } = await getRequestDisplaySettings();
    const amountBorrowedMinor = typedAmountBorrowed(formData, numberFormat, currency);
    if (amountBorrowedMinor === null) {
      const message = 'Amount borrowed is required';
      throw new ValidationError(message, { amountBorrowedMinor: message });
    }
    return updateTrancheTerms(ctx, trancheId, {
      ...typedTerms(formData, numberFormat),
      amountBorrowedMinor,
    });
  }, [mortgagePath(mortgageId)]);
}

/**
 * Deletes a Tranche entered by mistake, refused while a Transaction, Split line or Refinancing
 * still names it, then opens the Mortgage page without it, over the same Period. Its loan Account's
 * pages show it in no Tranche from then on.
 */
export async function deleteTrancheAction(
  mortgageId: string,
  trancheId: string,
  period: PeriodPreset,
  _previous: unknown,
  _formData: FormData,
): Promise<ActionResult<void>> {
  const result = await runAndRevalidate(
    async () => deleteTranche(await getServiceContext(), trancheId),
    [mortgagePath(mortgageId)],
    ['/accounts', 'layout'],
  );
  if (!result.ok) return result;
  redirect(mortgagePeriodHref(mortgageId, period));
}

/** Pledges the chosen 3a Account to the Mortgage: Net worth stays as it is. */
export async function pledgeAccountAction(
  mortgageId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Pledge>> {
  return runAndRevalidate(
    async () =>
      pledgeAccount(await getServiceContext(), mortgageId, {
        accountId: formText(formData, 'accountId'),
      }),
    [mortgagePath(mortgageId)],
  );
}

/** Releases the pledge of a 3a Account. */
export async function unpledgeAccountAction(
  mortgageId: string,
  accountId: string,
  _previous: unknown,
  _formData: FormData,
): Promise<ActionResult<void>> {
  return runAndRevalidate(
    async () => unpledgeAccount(await getServiceContext(), accountId),
    [mortgagePath(mortgageId)],
  );
}
