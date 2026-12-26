'use client';

import { useState } from 'react';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import type { MoneyDirection } from '@/lib/manual-transactions/direction';
import type { Transaction } from '@/server/services/transactions/model';
import { updateManualTransactionAction } from './actions';
import { FixedAccountField } from './fixed-account-field';
import { ManualTransactionFields } from './manual-transaction-fields';

interface EditManualTransactionFormProps {
  transaction: Pick<
    Transaction,
    | 'id'
    | 'accountId'
    | 'bookingDate'
    | 'amountMinor'
    | 'currency'
    | 'rawDescription'
    | 'counterpartyName'
  > & { accountName: string };
}

/**
 * The Edit drawer's Manual transaction form: the fields it was added with, its Account stated as
 * text, as it stays on it. Saving closes the drawer and the page announces it.
 */
export function EditManualTransactionForm({ transaction }: EditManualTransactionFormProps) {
  const fmt = useFormatter();
  const { id, accountId, accountName, currency, amountMinor } = transaction;
  const [direction, setDirection] = useState<MoneyDirection>(amountMinor > 0 ? 'in' : 'out');
  const [state, formAction, isPending] = useSaveAction(
    updateManualTransactionAction.bind(null, accountId, id),
    (saved) => ({ announce: `Manual transaction ${saved.rawDescription} saved.` }),
  );
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const amountError = fieldErrors?.amount ?? fieldErrors?.amountMinor;

  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <FixedAccountField account={{ id: accountId, name: accountName, currency }} />
      <ManualTransactionFields
        values={{
          bookingDate: transaction.bookingDate,
          amount: fmt.amount(Math.abs(amountMinor), { currency, hasCurrencyCode: false }),
          description: transaction.rawDescription,
          counterpartyName: transaction.counterpartyName ?? '',
        }}
        direction={direction}
        onDirectionChange={setDirection}
        currency={currency}
        amountError={amountError}
      />
      {state && !state.ok && !amountError && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
