'use client';

import { startTransition, useActionState, type FormEvent } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { DateInputField } from '@/components/date-field';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import type { Transaction } from '@/server/services/transactions/model';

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
 * Edits a Manual transaction on its own page; Enter submits. New ones are added in the Add
 * drawer (`CreateManualTransactionForm`).
 */
export function ManualTransactionForm({
  action,
  currency,
  submitLabel,
  transaction,
}: ManualTransactionFormProps) {
  const fmt = useFormatter();
  const [state, formAction, isPending] = useActionState(action, null);

  // Submit without React's automatic form reset: a rejected edit keeps what was typed.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[10rem_9rem_1fr_1fr_auto] sm:items-end">
        <DateInputField
          label="Date"
          name="bookingDate"
          required
          defaultValue={transaction.bookingDate}
        />
        <TextField
          label={`Amount (${currency})`}
          name="amount"
          inputMode="decimal"
          required
          autoComplete="off"
          placeholder={fmt.amount(-123450)}
          defaultValue={fmt.amount(transaction.amountMinor)}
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
      </div>
      {state && !state.ok && <FieldError message={state.error} />}
      {state?.ok && (
        <p role="status" className="text-sm text-positive">
          Saved.
        </p>
      )}
    </form>
  );
}
