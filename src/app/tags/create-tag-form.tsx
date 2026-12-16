'use client';

import { useActionState } from 'react';
import { AddDrawerForm, useAddDrawer } from '@/components/add-drawer';
import { FieldError, TextField } from '@/components/form';
import type { ActionResult } from '@/server/actions';
import type { Tag } from '@/server/services/tags';
import { createTagAction } from './actions';

/**
 * The Add drawer's Tag form: its name. Once created, the drawer closes on the new Tag, open in the
 * detail pane (the list's filter kept), and the page announces it.
 */
export function CreateTagForm() {
  const { finish } = useAddDrawer();
  const [state, formAction, isPending] = useActionState(
    async (previous: ActionResult<Tag> | null, formData: FormData) => {
      const result = await createTagAction(previous, formData);
      if (result.ok) {
        finish({
          announce: `Tag ${result.data.name} added.`,
          params: { tag: result.data.id },
        });
      }
      return result;
    },
    null,
  );

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Tag name" name="name" required maxLength={100} autoComplete="off" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
