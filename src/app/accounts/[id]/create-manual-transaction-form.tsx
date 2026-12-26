'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { AddDrawerForm, isAddAnother, useAddDrawer } from '@/components/add-drawer';
import { ChoiceField } from '@/components/choice-field';
import { FieldError } from '@/components/form';
import {
  addAnotherValues,
  EMPTY_MANUAL_TRANSACTION,
  manualTransactionValues,
  type ManualTransactionValues,
} from '@/lib/manual-transactions/add-another';
import type { MoneyDirection } from '@/lib/manual-transactions/direction';
import type { ActionResult } from '@/server/actions';
import type { Transaction } from '@/server/services/transactions/model';
import { createManualTransactionAction } from './actions';
import { FixedAccountField, type AccountChoice } from './fixed-account-field';
import { ManualTransactionFields } from './manual-transaction-fields';

type CreateManualTransactionFormProps = {
  /** The day the date starts on: today. */
  today: string;
} & (
  | {
      /** The Account page's Account: fixed, stated as text. */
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
 * Transactions list), date, whether its money goes out (the default) or comes in, amount,
 * description and counterparty. Add closes the drawer on it;
 * "Add and add another" keeps the drawer open with the date and the Account, the rest cleared and
 * the cursor in Amount, so a batch is typed in one go. Either way the page announces it.
 */
export function CreateManualTransactionForm({
  today,
  account,
  accounts,
}: CreateManualTransactionFormProps) {
  const { finish, announce } = useAddDrawer();
  const [values, setValues] = useState<ManualTransactionValues>({
    ...EMPTY_MANUAL_TRANSACTION,
    accountId: account?.id ?? '',
    bookingDate: today,
  });
  // How many were added with "Add and add another": each starts the form afresh.
  const [round, setRound] = useState(0);
  const [accountId, setAccountId] = useState(values.accountId);
  const [direction, setDirection] = useState<MoneyDirection>('out');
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
      setDirection('out');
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

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const amountError = fieldErrors?.amount ?? fieldErrors?.amountMinor;

  return (
    <AddDrawerForm key={round} action={formAction} isPending={isPending}>
      {account ? (
        <FixedAccountField account={account} />
      ) : (
        <ChoiceField
          label="Account"
          name="accountId"
          required
          defaultValue={values.accountId}
          onValueChange={setAccountId}
          placeholder="Choose an Account…"
          options={accounts.map((choice) => ({ value: choice.id, label: choice.name }))}
        />
      )}
      <ManualTransactionFields
        values={values}
        direction={direction}
        onDirectionChange={setDirection}
        currency={currency}
        amountError={amountError}
        amountRef={amountRef}
      />
      {state && !state.ok && !amountError && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
