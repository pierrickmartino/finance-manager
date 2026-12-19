'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { FieldError, TextField } from '@/components/form';
import { createPayeeAction } from './actions';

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
