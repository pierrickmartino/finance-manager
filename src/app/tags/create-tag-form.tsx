'use client';

import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { FieldError, TextField } from '@/components/form';
import { createTagAction } from './actions';

/**
 * The Add drawer's Tag form: its name. Once created, the drawer closes on the new Tag, open in the
 * detail pane (the list's filter kept), and the page announces it.
 */
export function CreateTagForm() {
  const [state, formAction, isPending] = useCreateAction(createTagAction, (tag) => ({
    announce: `Tag ${tag.name} added.`,
    params: { tag: tag.id },
  }));

  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField label="Tag name" name="name" required maxLength={100} autoComplete="off" />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}
