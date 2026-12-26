'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, TextField } from '@/components/form';
import { WebsiteField } from '@/components/website-field';
import type { Bank } from '@/server/services/banks';
import { createBankAction, updateBankAction } from './actions';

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
      <WebsiteField placeholder="ubs.com" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

/** The Edit drawer's Bank form: its name and its website. */
export function EditBankForm({ bank }: { bank: Bank }) {
  const [state, formAction, isPending] = useSaveAction(
    updateBankAction.bind(null, bank.id),
    (saved) => ({ announce: `Bank ${saved.name} saved.` }),
  );

  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Bank name"
        name="name"
        required
        maxLength={100}
        autoComplete="off"
        defaultValue={bank.name}
      />
      <WebsiteField placeholder="ubs.com" website={bank.website} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
