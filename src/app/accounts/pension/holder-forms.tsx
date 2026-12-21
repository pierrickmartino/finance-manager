'use client';

import { ActionForm } from '@/components/action-form';
import { AddDrawerForm, useCreateAction } from '@/components/add-drawer';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import { DANGER_BUTTON_CLASS } from '@/components/surface';
import type { Holder } from '@/server/services/pension';
import { createHolderAction, deleteHolderAction, renameHolderAction } from './actions';

const NAME_MAX_LENGTH = 100;

/** The Add drawer's Holder form: its name. Once created, the drawer closes and the page says so. */
export function CreateHolderForm() {
  const [state, formAction, isPending] = useCreateAction(createHolderAction, (holder) => ({
    announce: `Holder ${holder.name} added.`,
  }));
  return (
    <AddDrawerForm action={formAction} isPending={isPending}>
      <TextField
        label="Holder name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
      />
      {state && !state.ok && <FieldError message={state.error} />}
    </AddDrawerForm>
  );
}

export function RenameHolderForm({ holder }: { holder: Holder }) {
  return (
    <ActionForm
      action={renameHolderAction.bind(null, holder.id)}
      label={`Rename ${holder.name}`}
      successMessage="Renamed."
    >
      <TextField
        label="Name"
        name="name"
        required
        maxLength={NAME_MAX_LENGTH}
        autoComplete="off"
        defaultValue={holder.name}
      />
      <SubmitButton isPending={false} tone="secondary">
        Rename
      </SubmitButton>
    </ActionForm>
  );
}

/** Deletes the Holder, once confirmed; refused, saying why, while a 3a Account, a Pension asset
 * or a Life policy names it. */
export function DeleteHolderButton({ holder }: { holder: Holder }) {
  return (
    <ActionForm
      action={deleteHolderAction.bind(null, holder.id)}
      label={`Delete ${holder.name}`}
      confirmMessage={`Delete the Holder ${holder.name}?`}
    >
      <button type="submit" className={`touch-target ${DANGER_BUTTON_CLASS}`}>
        Delete Holder
      </button>
    </ActionForm>
  );
}
