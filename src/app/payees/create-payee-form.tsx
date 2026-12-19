'use client';

import { useActionState } from 'react';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { FieldError, TextField } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import type { Payee } from '@/server/services/payees';
import { createPayeeAction } from './actions';

/**
 * The Add drawer's Payee form: its name. Once created, the drawer closes on the new Payee, opened
 * in the list as it stands (filter, order and Period kept), and the page announces it.
 */
export function CreatePayeeForm() {
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Payee> | null, formData: FormData) => {
      const result = await createPayeeAction(previous, formData);
      if (result.ok) {
        finish({
          announce: `Payee ${result.data.name} added.`,
          params: { payee: result.data.id },
        });
      }
      return result;
    },
    null,
  );

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Payee name" name="name" required maxLength={100} autoComplete="off" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
