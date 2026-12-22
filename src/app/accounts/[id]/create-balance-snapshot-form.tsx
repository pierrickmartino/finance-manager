'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { DateInputField } from '@/components/date-field';
import { FieldError, TextField } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import { recordBalanceSnapshotAction } from './actions';
import { FixedAccountField, type AccountChoice } from './fixed-account-field';

/**
 * The Add drawer's Balance snapshot form on an Account's page: the Account, stated as
 * text, the snapshot's date and the balance the bank stated. Once recorded, the drawer closes
 * and the page announces it, its check against the computed balance in the list.
 */
export function CreateBalanceSnapshotForm({ account }: { account: AccountChoice }) {
  const fmt = useFormatter();
  const [state, formAction, isPending] = useCreateAction(
    recordBalanceSnapshotAction.bind(null, account.id),
    (snapshot) => ({ announce: `Balance snapshot of ${fmt.date(snapshot.date)} added.` }),
  );

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;
  const balanceError = fieldErrors?.balance ?? fieldErrors?.balanceMinor;

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <FixedAccountField account={account} />
      <DateInputField
        label="Snapshot date"
        name="date"
        required
        hint="The date on the statement."
      />
      <TextField
        label={`Balance (${account.currency})`}
        name="balance"
        inputMode="decimal"
        required
        autoComplete="off"
        placeholder={fmt.amount(0)}
        error={balanceError}
      />
      {state && !state.ok && !balanceError && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
