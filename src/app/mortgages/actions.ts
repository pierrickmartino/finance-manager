'use server';

import { revalidatePath } from 'next/cache';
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
  createMortgage,
  pledgeAccount,
  renameMortgage,
  unpledgeAccount,
  updateTrancheTerms,
  type Mortgage,
  type Pledge,
  type RateType,
  type TrancheTerms,
  type TrancheTermsInput,
} from '@/server/services/mortgages';
import { MORTGAGES_PATH, mortgagePath } from './view';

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
    async () => createMortgage(await getServiceContext(), { name: formText(formData, 'name') }),
    [MORTGAGES_PATH, 'layout'],
  );
}

export async function renameMortgageAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Mortgage>> {
  return runAndRevalidate(
    async () => renameMortgage(await getServiceContext(), id, { name: formText(formData, 'name') }),
    [MORTGAGES_PATH, 'layout'],
  );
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

/** An opening balance typed in the Account's Currency; null when left blank. */
function typedOpeningBalance(
  formData: FormData,
  numberFormat: NumberFormat,
  currency: string,
): number | null {
  const text = formText(formData, 'openingBalance').trim();
  if (text === '') return null;
  return (
    parseAmount(text, numberFormat, currency) ??
    notANumber(text, 'openingBalanceMinor', 'Opening balance')
  );
}

/** The terms typed in a Tranche form: rate type, rate, start and Maturity dates. */
function typedTerms(formData: FormData, numberFormat: NumberFormat): TrancheTermsInput {
  return {
    // Validated by the service; the cast only satisfies the compile-time input type.
    rateType: formText(formData, 'rateType') as RateType,
    rateBasisPoints: typedRate(formData, numberFormat),
    startDate: formText(formData, 'startDate'),
    maturityDate: formText(formData, 'maturityDate'),
  };
}

/**
 * Makes the chosen loan Account a Tranche of the Mortgage. The rate is typed as a percentage and
 * the opening balance in the Account's Currency, both in the user's number format. A blank
 * opening balance converts a loan that so far had only Balance snapshots (ADR-0042).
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
        openingBalanceMinor: typedOpeningBalance(formData, numberFormat, currency),
        openingDate: formText(formData, 'openingDate'),
      });
    },
    [mortgagePath(mortgageId)],
    ['/accounts', 'layout'],
  );
}

/** Edits a Tranche's terms; the rate is typed as a percentage in the user's number format. */
export async function updateTrancheTermsAction(
  mortgageId: string,
  accountId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<TrancheTerms>> {
  return runAndRevalidate(async () => {
    const ctx = await getServiceContext();
    const { numberFormat } = await getRequestDisplaySettings();
    return updateTrancheTerms(ctx, accountId, typedTerms(formData, numberFormat));
  }, [mortgagePath(mortgageId)]);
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
