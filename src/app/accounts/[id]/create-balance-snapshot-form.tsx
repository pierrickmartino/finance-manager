'use client';

import { useActionState } from 'react';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { DateInputField } from '@/components/date-field';
import { FieldError, TextField } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import type { ActionResult } from '@/server/actions';
import type { BalanceSnapshot } from '@/server/services/balance-snapshots';
import { recordBalanceSnapshotAction } from './actions';
import { FixedAccountField, type AccountChoice } from './fixed-account-field';

/**
 * The Add drawer's Balance snapshot form on an Account's page: the Account, fixed and shown
 * read-only, the snapshot's date and the balance the bank stated. Once recorded, the drawer closes
 * and the page announces it, its check against the computed balance in the list.
 */
export function CreateBalanceSnapshotForm({ account }: { account: AccountChoice }) {
  const fmt = useFormatter();
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<BalanceSnapshot> | null, formData: FormData) => {
      const result = await recordBalanceSnapshotAction(account.id, previous, formData);
      if (result.ok) {
        finish({ announce: `Balance snapshot of ${fmt.date(result.data.date)} added.` });
      }
      return result;
    },
    null,
  );

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <FixedAccountField account={account} />
      <DateInputField label="Snapshot date" name="date" required />
      <TextField
        label={`Balance (${account.currency})`}
        name="balance"
        inputMode="decimal"
        required
        autoComplete="off"
        placeholder={fmt.amount(0)}
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
