'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { EditDrawerForm, useSaveAction } from '@/components/edit-drawer';
import { FieldError, TextField } from '@/components/form';
import { WebsiteField } from '@/components/website-field';
import type { Payee } from '@/server/services/payees';
import { createPayeeAction, updatePayeeAction } from './actions';

/**
 * The Add drawer's Payee form: its name. Once created, the drawer closes on the new Payee, opened
 * in the list as it stands (filter, order and Period kept), and the page announces it.
 */
export function CreatePayeeForm() {
  const [state, formAction, isPending] = useCreateAction(createPayeeAction, (payee) => ({
    announce: `Payee ${payee.name} added.`,
    params: { payee: payee.id },
  }));

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Payee name" name="name" required maxLength={100} autoComplete="off" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

/** The Edit drawer's Payee form: its name and its website. */
export function EditPayeeForm({ payee }: { payee: Pick<Payee, 'id' | 'name' | 'website'> }) {
  const [state, formAction, isPending] = useSaveAction(
    updatePayeeAction.bind(null, payee.id),
    (saved) => ({ announce: `Payee ${saved.name} saved.` }),
  );

  return (
    <EditDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Payee name"
        name="name"
        required
        maxLength={100}
        autoComplete="off"
        defaultValue={payee.name}
      />
      <WebsiteField placeholder="netflix.com" website={payee.website} />
      {state && !state.ok && <FieldError message={state.error} />}
    </EditDrawerForm>
  );
}
