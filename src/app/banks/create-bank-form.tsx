'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { FieldError, TextField } from '@/components/form';
import { createBankAction } from './actions';

/**
 * The Add drawer's Bank form: its name and, optionally, its website (where its logo comes from).
 * Once created, the drawer closes on the new Bank, selected, and the page announces it.
 */
export function CreateBankForm() {
  const [state, formAction, isPending] = useCreateAction(createBankAction, (bank) => ({
    announce: `Bank ${bank.name} added.`,
    params: { bank: bank.id },
  }));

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
