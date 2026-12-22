'use server';

import { revalidatePath } from 'next/cache';
import { accountHref } from '@/lib/accounts/links';
import { redirect } from 'next/navigation';
import { parseAmount } from '@/lib/format/parse-amount';
import { createFormatter } from '@/lib/format';
import {
  DIRECTION_FIELD,
  moneyDirectionOf,
  signedAmount,
} from '@/lib/manual-transactions/direction';
import { formText, runAction, type ActionResult } from '@/server/actions';
import { getServiceContext } from '@/server/app-context';
import { getRequestDisplaySettings } from '@/server/formatter';
import { getAccount } from '@/server/services/accounts';
import {
  deleteBalanceSnapshot,
  recordBalanceSnapshot,
  type BalanceSnapshot,
} from '@/server/services/balance-snapshots';
import { ValidationError } from '@/server/services/errors';
import type { ServiceContext } from '@/server/services/context';
import {
  deleteManualTransaction,
  createManualTransaction,
  updateManualTransaction,
  type ManualTransactionInput,
} from '@/server/services/transactions/manual';
import type { Transaction } from '@/server/services/transactions/model';

/** The amount an unreadable one is answered with, in the user's number format. */
const EXAMPLE_AMOUNT_MINOR = 1_234_50;

/**
 * Reads an amount typed in the user's number format, in the Account's Currency. A failure names
 * its field, so the form shows it there.
 */
async function readAmount(
  ctx: ServiceContext,
  accountId: string,
  formData: FormData,
  field: string,
  label: string,
): Promise<number> {
  const text = formText(formData, field).trim();
  if (text === '') {
    const message = `${label} is required`;
    throw new ValidationError(message, { [field]: message });
  }
  const [{ currency }, settings] = await Promise.all([
    getAccount(ctx, accountId),
    getRequestDisplaySettings(),
  ]);
  const minor = parseAmount(text, settings.numberFormat, currency);
  if (minor === null) {
    const example = createFormatter(settings).amount(EXAMPLE_AMOUNT_MINOR);
    const message = `"${text}" is not an amount. Type one like ${example}.`;
    throw new ValidationError(message, { [field]: message });
  }
  return minor;
}

async function manualFormInput(
  ctx: ServiceContext,
  accountId: string,
  formData: FormData,
): Promise<ManualTransactionInput> {
  const typedMinor = await readAmount(ctx, accountId, formData, 'amount', 'Amount');
  return {
    bookingDate: formText(formData, 'bookingDate'),
    amountMinor: signedAmount(typedMinor, moneyDirectionOf(formData.get(DIRECTION_FIELD))),
    description: formText(formData, 'description'),
    counterpartyName: formText(formData, 'counterpartyName'),
  };
}

/** Balances and snapshot checks change: the Accounts overview and every Account page. */
function revalidateAccounts(): void {
  revalidatePath('/accounts', 'layout');
}

export async function createManualTransactionAction(
  accountId: string,
  _previous: ActionResult<Transaction> | null,
  formData: FormData,
): Promise<ActionResult<Transaction>> {
  const result = await runAction(async () => {
    const ctx = await getServiceContext();
    const input = await manualFormInput(ctx, accountId, formData);
    return createManualTransaction(ctx, { accountId, ...input });
  });
  if (result.ok) revalidateAccounts();
  return result;
}

export async function updateManualTransactionAction(
  accountId: string,
  id: string,
  _previous: ActionResult<Transaction> | null,
  formData: FormData,
): Promise<ActionResult<Transaction>> {
  const result = await runAction(async () => {
    const ctx = await getServiceContext();
    return updateManualTransaction(ctx, id, await manualFormInput(ctx, accountId, formData));
  });
  if (result.ok) revalidateAccounts();
  return result;
}

export async function deleteManualTransactionAction(
  accountId: string,
  id: string,
  _previous: ActionResult | null,
): Promise<ActionResult> {
  const result = await runAction(async () => {
    await deleteManualTransaction(await getServiceContext(), id);
  });
  if (!result.ok) return result;
  revalidateAccounts();
  redirect(accountHref(accountId, { tab: 'manage' }));
}

export async function recordBalanceSnapshotAction(
  accountId: string,
  _previous: ActionResult<BalanceSnapshot> | null,
  formData: FormData,
): Promise<ActionResult<BalanceSnapshot>> {
  const result = await runAction(async () => {
    const ctx = await getServiceContext();
    return recordBalanceSnapshot(ctx, {
      accountId,
      date: formText(formData, 'date'),
      balanceMinor: await readAmount(ctx, accountId, formData, 'balance', 'Balance'),
    });
  });
  if (result.ok) revalidateAccounts();
  return result;
}

export async function deleteBalanceSnapshotAction(
  accountId: string,
  id: string,
  _previous: ActionResult | null,
): Promise<ActionResult> {
  const result = await runAction(async () => {
    await deleteBalanceSnapshot(await getServiceContext(), id);
  });
  if (result.ok) revalidateAccounts();
  return result;
}
