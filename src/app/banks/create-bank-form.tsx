'use client';

import { useActionState } from 'react';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { FieldError, TextField } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import type { Bank } from '@/server/services/banks';
import { createBankAction } from './actions';

/**
 * The Add drawer's Bank form: its name and, optionally, its website (where its logo comes from).
 * Once created, the drawer closes on the new Bank, selected, and the page announces it.
 */
export function CreateBankForm() {
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Bank> | null, formData: FormData) => {
      const result = await createBankAction(previous, formData);
      if (result.ok) {
        finish({
          announce: `Bank ${result.data.name} added.`,
          params: { bank: result.data.id },
        });
      }
      return result;
    },
    null,
  );

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Bank name" name="name" required maxLength={100} autoComplete="off" />
      <TextField
        label="Website (optional)"
        name="website"
        inputMode="url"
        placeholder="ubs.com"
        autoComplete="off"
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
