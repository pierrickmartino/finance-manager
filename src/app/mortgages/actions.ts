'use server';

import { revalidatePath } from 'next/cache';
import { parseAmount } from '@/lib/format/parse-amount';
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
  type Mortgage,
  type Pledge,
  type RateType,
  type TrancheTerms,
} from '@/server/services/mortgages';
import { MORTGAGES_PATH, mortgageHref } from './view';

/** A rate typed as a percentage with up to two decimals ("1.25") is that many basis points. */
const RATE_DECIMALS_CURRENCY = 'CHF';

export async function createMortgageAction(
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Mortgage>> {
  const result = await runAction(async () =>
    createMortgage(await getServiceContext(), { name: formText(formData, 'name') }),
  );
  if (result.ok) revalidatePath(MORTGAGES_PATH, 'layout');
  return result;
}

export async function renameMortgageAction(
  id: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Mortgage>> {
  const result = await runAction(async () =>
    renameMortgage(await getServiceContext(), id, { name: formText(formData, 'name') }),
  );
  if (result.ok) revalidatePath(MORTGAGES_PATH, 'layout');
  return result;
}

/** A number typed in the user's number format, or a field error saying it is not one. */
function parseTyped(
  text: string,
  numberFormat: Parameters<typeof parseAmount>[1],
  field: string,
  label: string,
  currency: string,
): number {
  const parsed = parseAmount(text.trim(), numberFormat, currency);
  if (parsed === null) {
    const message = `${label} "${text.trim()}" is not a number`;
    throw new ValidationError(message, { [field]: message });
  }
  return parsed;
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
  const result = await runAction(async () => {
    const ctx = await getServiceContext();
    const { numberFormat } = await getRequestDisplaySettings();
    const accountId = formText(formData, 'accountId');
    if (accountId === '') {
      throw new ValidationError('Account is required', { accountId: 'Account is required' });
    }
    const { currency } = await getAccount(ctx, accountId);
    const openingBalance = formText(formData, 'openingBalance');
    return addTranche(ctx, mortgageId, {
      accountId,
      // Validated by the service; the cast only satisfies the compile-time input type.
      rateType: formText(formData, 'rateType') as RateType,
      rateBasisPoints: parseTyped(
        formText(formData, 'rate'),
        numberFormat,
        'rateBasisPoints',
        'Rate',
        RATE_DECIMALS_CURRENCY,
      ),
      startDate: formText(formData, 'startDate'),
      maturityDate: formText(formData, 'maturityDate'),
      openingBalanceMinor:
        openingBalance === ''
          ? null
          : parseTyped(
              openingBalance,
              numberFormat,
              'openingBalanceMinor',
              'Opening balance',
              currency,
            ),
      openingDate: formText(formData, 'openingDate'),
    });
  });
  if (result.ok) {
    revalidatePath(mortgageHref(mortgageId));
    revalidatePath('/accounts', 'layout');
  }
  return result;
}

/** Pledges the chosen 3a Account to the Mortgage: Net worth stays as it is. */
export async function pledgeAccountAction(
  mortgageId: string,
  _previous: unknown,
  formData: FormData,
): Promise<ActionResult<Pledge>> {
  const result = await runAction(async () =>
    pledgeAccount(await getServiceContext(), mortgageId, {
      accountId: formText(formData, 'accountId'),
    }),
  );
  if (result.ok) revalidatePath(mortgageHref(mortgageId));
  return result;
}

/** Releases the pledge of a 3a Account. */
export async function unpledgeAccountAction(
  mortgageId: string,
  accountId: string,
  _previous: unknown,
  _formData: FormData,
): Promise<ActionResult<void>> {
  const result = await runAction(async () => unpledgeAccount(await getServiceContext(), accountId));
  if (result.ok) revalidatePath(mortgageHref(mortgageId));
  return result;
}
