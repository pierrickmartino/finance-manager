'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { AddDrawerForm, isAddAnother, useAddDrawer } from '@/components/add-drawer';
import { FieldError, SelectField, TextField } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import {
  addAnotherValues,
  EMPTY_MANUAL_TRANSACTION,
  manualTransactionValues,
  type ManualTransactionValues,
} from '@/lib/manual-transactions/add-another';
import type { ActionResult } from '@/server/actions';
import type { Transaction } from '@/server/services/transactions/model';
import { createManualTransactionAction } from './actions';
import { FixedAccountField, type AccountChoice } from './fixed-account-field';

type CreateManualTransactionFormProps = {
  /** The day the date starts on: today. */
  today: string;
} & (
  | {
      /** The Account page's Account: fixed, shown read-only. */
      account: AccountChoice;
      accounts?: never;
    }
  | {
      /** The Accounts to choose among (those that aren't archived), on the Transactions list. */
      accounts: readonly AccountChoice[];
      account?: never;
    }
);

/**
 * The Add drawer's Manual transaction form: its Account (fixed on the Account page, chosen on the
 * Transactions list), date, amount, description and counterparty. Add closes the drawer on it;
 * "Add and add another" keeps the drawer open with the date and the Account, the rest cleared and
 * the cursor in Amount, so a batch is typed in one go. Either way the page announces it.
 */
export function CreateManualTransactionForm({
  today,
  account,
  accounts,
}: CreateManualTransactionFormProps) {
  const fmt = useFormatter();
  const { finish, announce } = useAddDrawer();
  const [values, setValues] = useState<ManualTransactionValues>({
    ...EMPTY_MANUAL_TRANSACTION,
    accountId: account?.id ?? '',
    bookingDate: today,
  });
  // How many were added with "Add and add another": each starts the form afresh.
  const [round, setRound] = useState(0);
  const [accountId, setAccountId] = useState(values.accountId);
  const amountRef = useRef<HTMLInputElement>(null);
  const currency = (account ?? accounts?.find((choice) => choice.id === accountId))?.currency;

  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Transaction> | null, formData: FormData) => {
      const submitted = manualTransactionValues(formData);
      const result = await createManualTransactionAction(submitted.accountId, previous, formData);
      if (!result.ok) return result;
      const added = `Manual transaction ${result.data.rawDescription} added.`;
      if (!isAddAnother(formData)) {
        finish({ announce: added });
        return result;
      }
      setValues(addAnotherValues(submitted));
      setRound((count) => count + 1);
      announce(added);
      return null;
    },
    null,
  );

  // The next one starts in Amount, once the form is enabled again.
  useEffect(() => {
    if (round > 0 && !isPending) amountRef.current?.focus();
  }, [round, isPending]);

  return (
    <AddDrawerForm key={round} action={formAction} isPending={isPending}>
      {account ? (
        <FixedAccountField account={account} />
      ) : (
        <SelectField
          label="Account"
          name="accountId"
          required
          defaultValue={values.accountId}
          onChange={(event) => setAccountId(event.target.value)}
          options={[
            { value: '', label: 'Choose an Account…' },
            ...accounts.map((choice) => ({ value: choice.id, label: choice.name })),
          ]}
        />
      )}
      <TextField
        label="Date"
        name="bookingDate"
        type="date"
        required
        defaultValue={values.bookingDate}
      />
      <TextField
        label={currency ? `Amount (${currency})` : 'Amount'}
        name="amount"
        inputMode="decimal"
        required
        autoComplete="off"
        ref={amountRef}
        placeholder={fmt.amount(-123450)}
        defaultValue={values.amount}
      />
      <TextField
        label="Description"
        name="description"
        required
        maxLength={500}
        autoComplete="off"
        defaultValue={values.description}
      />
      <TextField
        label="Counterparty"
        name="counterpartyName"
        maxLength={500}
        autoComplete="off"
        defaultValue={values.counterpartyName}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
