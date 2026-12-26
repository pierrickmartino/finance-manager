'use client';

import { startTransition, useActionState, useState, type FormEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { DateInputField } from '@/components/date-field';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { FORM_WIDTH_CLASS } from '@/components/surface';
import { typedDirection, type MoneyDirection } from '@/lib/manual-transactions/direction';
import type { ActionResult } from '@/server/actions';
import type { Transaction } from '@/server/services/transactions/model';
import { MoneyDirectionField } from './money-direction-field';

type TransactionAction = (
  previous: ActionResult<Transaction> | null,
  formData: FormData,
) => Promise<ActionResult<Transaction>>;

interface ManualTransactionFormProps {
  action: TransactionAction;
  currency: string;
  submitLabel: string;
  /** The Manual transaction being edited, which fills the form. */
  transaction: Transaction;
}

/**
 * Edits a Manual transaction on its own page; Enter submits. Its fields are the Add drawer's
 * (`CreateManualTransactionForm`), the amount without a sign beside Money out or Money in.
 */
export function ManualTransactionForm({
  action,
  currency,
  submitLabel,
  transaction,
}: ManualTransactionFormProps) {
  const fmt = useFormatter();
  const [state, formAction, isPending] = useActionState(action, null);
  const [direction, setDirection] = useState<MoneyDirection>(
    transaction.amountMinor > 0 ? 'in' : 'out',
  );
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const amountError = fieldErrors?.amount ?? fieldErrors?.amountMinor;

  // Submit without React's automatic form reset: a rejected edit keeps what was typed.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={onSubmit} className={`flex flex-col gap-4 ${FORM_WIDTH_CLASS}`}>
      <DateInputField
        label="Date"
        name="bookingDate"
        required
        defaultValue={transaction.bookingDate}
      />
      <MoneyDirectionField value={direction} onChange={setDirection} />
      <TextField
        label={`Amount (${currency})`}
        name="amount"
        inputMode="decimal"
        required
        autoComplete="off"
        placeholder={fmt.amount(123450)}
        defaultValue={fmt.amount(Math.abs(transaction.amountMinor))}
        // A sign typed by habit keeps its meaning, and the choice shows it.
        onChange={(event) => setDirection(typedDirection(event.target.value) ?? direction)}
        error={amountError}
      />
      <TextField
        label="Description"
        name="description"
        required
        maxLength={500}
        autoComplete="off"
        defaultValue={transaction.rawDescription}
      />
      <TextField
        label="Counterparty"
        name="counterpartyName"
        maxLength={500}
        autoComplete="off"
        defaultValue={transaction.counterpartyName ?? ''}
      />
      <div>
        <SubmitButton isPending={isPending}>{submitLabel}</SubmitButton>
      </div>
      {state && !state.ok && !amountError && <FieldError message={state.error} />}
      {state?.ok && (
        <p role="status" className="text-sm text-positive">
          Saved.
        </p>
      )}
    </form>
  );
}
